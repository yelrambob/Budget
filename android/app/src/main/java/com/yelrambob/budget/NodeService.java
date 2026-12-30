package com.yelrambob.budget;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.os.Binder;
import android.os.IBinder;
import android.os.Parcel;
import android.os.Process;
import android.system.Os;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.PrintWriter;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.SecureRandom;
import java.util.TimeZone;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Runs the Budget server (Node.js) in its own process, for as long as the app is open.
 *
 * Files, all private to the app, in files/budget:
 *   data/budget.db  the data
 *   import.db       a checked database waiting to replace it at the next start
 *   server/         the unpacked server
 */
public class NodeService extends Service {
    static final int GET_ADDRESS = IBinder.FIRST_CALL_TRANSACTION;
    static final int STOP = IBinder.FIRST_CALL_TRANSACTION + 1;

    private int port;
    private String key;

    static File dir(Context c) {
        return new File(c.getFilesDir(), "budget");
    }

    static File database(Context c) {
        return new File(dir(c), "data/budget.db");
    }

    static File pendingImport(Context c) {
        return new File(dir(c), "import.db");
    }

    static File errorFile(Context c) {
        return new File(dir(c), "error.txt");
    }

    private static native int runNode(String[] args, String logFile);

    private final Binder binder = new Binder() {
        @Override
        protected boolean onTransact(int code, Parcel data, Parcel reply, int flags) {
            if (code == GET_ADDRESS && reply != null) {
                reply.writeInt(port);
                reply.writeString(key);
                return true;
            }
            if (code == STOP) {
                Process.killProcess(Process.myPid());
                return true;
            }
            return false;
        }
    };

    @Override
    public IBinder onBind(Intent intent) {
        return binder;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        errorFile(this).delete();
        try (ServerSocket s = new ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))) {
            port = s.getLocalPort();
        } catch (IOException e) {
            port = 8642;
        }
        byte[] random = new byte[32];
        new SecureRandom().nextBytes(random);
        StringBuilder hex = new StringBuilder();
        for (byte b : random) hex.append(String.format("%02x", b));
        key = hex.toString();

        // V8 needs a bigger stack than Android gives threads by default.
        new Thread(null, this::run, "node", 16 << 20).start();
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        // Node can't be started twice in one process, so the next start needs a new one.
        Process.killProcess(Process.myPid());
    }

    private void run() {
        try {
            File dir = dir(this);
            File server = new File(dir, "server");
            Files.createDirectories(new File(dir, "data").toPath());
            unpack(server);
            applyImport();
            String config = "{\"port\":" + port + ",\"key\":\"" + key + "\"}";
            Files.write(new File(dir, "run.json").toPath(), config.getBytes(StandardCharsets.UTF_8));

            Os.setenv("TZ", TimeZone.getDefault().getID(), true);
            Os.setenv("HOME", dir.getPath(), true);
            Os.setenv("TMPDIR", getCacheDir().getPath(), true);
            System.loadLibrary("node");
            System.loadLibrary("budget");
            runNode(new String[]{"node", new File(server, "main.mjs").getPath(), dir.getPath()},
                    new File(dir, "node.log").getPath());
        } catch (Throwable e) {
            Log.e("Budget", "The server could not start", e);
            try (PrintWriter w = new PrintWriter(errorFile(this))) {
                e.printStackTrace(w);
            } catch (IOException ignored) {
            }
        }
        Process.killProcess(Process.myPid());
    }

    /** Unpack the server the first time, and again after each app update. */
    private void unpack(File server) throws Exception {
        PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
        File marker = new File(server, ".complete-" + info.lastUpdateTime);
        if (marker.exists()) return;
        deleteAll(server);
        String root = server.getCanonicalPath() + File.separator;
        try (ZipInputStream zip = new ZipInputStream(getAssets().open("server.zip"))) {
            for (ZipEntry e; (e = zip.getNextEntry()) != null; ) {
                File f = new File(server, e.getName());
                if (!(f.getCanonicalPath() + File.separator).startsWith(root)) throw new IOException("Bad path " + e.getName());
                if (e.isDirectory()) {
                    Files.createDirectories(f.toPath());
                    continue;
                }
                Files.createDirectories(f.getParentFile().toPath());
                try (FileOutputStream out = new FileOutputStream(f)) {
                    copy(zip, out);
                }
            }
        }
        if (!marker.createNewFile()) throw new IOException("Could not finish unpacking");
    }

    private void applyImport() throws IOException {
        File pending = pendingImport(this);
        if (!pending.exists()) return;
        File db = database(this);
        // Left over from the old database; they must not be applied to the new one.
        for (String suffix : new String[]{"-journal", "-wal", "-shm"}) {
            Files.deleteIfExists(new File(db.getPath() + suffix).toPath());
        }
        if (!pending.renameTo(db)) throw new IOException("Could not put the loaded database in place");
    }

    static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buf = new byte[64 * 1024];
        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
    }

    private static void deleteAll(File f) {
        File[] children = f.listFiles();
        if (children != null) for (File c : children) deleteAll(c);
        f.delete();
    }
}
