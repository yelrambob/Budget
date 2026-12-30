package com.yelrambob.budget;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.graphics.Insets;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.os.Parcel;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Shows Budget in a WebView, from one of two places:
 *   "phone"   a server running inside this app (NodeService), with its data on the phone
 *   "server"  a Budget server somewhere else, such as a home server
 */
public class MainActivity extends Activity {
    private static final int PICK_IMPORT = 1;
    private static final int PICK_EXPORT = 2;
    private static final String OPTIONS = "com.yelrambob.budget.OPTIONS";

    private final ExecutorService background = Executors.newCachedThreadPool();
    private SharedPreferences prefs;
    private WebView web;
    private LinearLayout pane;
    private ScrollView paneScroll;

    /** Where the app being shown lives, e.g. http://127.0.0.1:41234 */
    private String base;
    private boolean clearHistory;

    private volatile ServiceConnection connection;
    private volatile IBinder node;
    private volatile int port;
    private volatile String key;
    private volatile boolean ready;

    // ---------- life cycle ----------

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("app", MODE_PRIVATE);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.surface));
        web = new WebView(this);
        root.addView(web, match());
        pane = new LinearLayout(this);
        pane.setOrientation(LinearLayout.VERTICAL);
        pane.setGravity(Gravity.CENTER);
        pane.setPadding(dp(28), dp(28), dp(28), dp(28));
        paneScroll = new ScrollView(this);
        paneScroll.setFillViewport(true);
        paneScroll.setBackgroundColor(getColor(R.color.surface));
        paneScroll.addView(pane);
        root.addView(paneScroll, match());
        setContentView(root);

        // Android 15 and later draw apps under the status bar and keyboard: keep clear of them.
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                        | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        setUpWebView();
        open();
        if (OPTIONS.equals(getIntent().getAction())) showOptions();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (OPTIONS.equals(intent.getAction())) showOptions();
    }

    @Override
    protected void onDestroy() {
        disconnect();
        background.shutdown();
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (paneScroll.getVisibility() != View.VISIBLE && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    /** Go to wherever this app was set up to go, or ask. */
    private void open() {
        disconnect();
        switch (prefs.getString("mode", "")) {
            case "phone" -> startPhone();
            case "server" -> load(prefs.getString("server", ""));
            default -> showSetup();
        }
    }

    // ---------- screens ----------

    private void showSetup() {
        boolean hasData = NodeService.database(this).exists();
        List<Button> buttons = new ArrayList<>();
        if (hasData) buttons.add(button("Use the budget on this phone", this::usePhone));
        buttons.add(button("Load budget.db from my computer", this::askImport));
        if (!hasData) buttons.add(button("Start fresh on this phone", this::usePhone));
        buttons.add(button("Connect to my server", this::askServer));
        showPane("💸 Budget", "Keep your budget on this phone, or connect to a server you run.", buttons);
    }

    private void showOptions() {
        List<String> labels = new ArrayList<>();
        List<Runnable> actions = new ArrayList<>();
        String mode = prefs.getString("mode", "");
        String now = switch (mode) {
            case "phone" -> "Your budget is on this phone";
            case "server" -> "Connected to " + prefs.getString("server", "");
            default -> getString(R.string.options);
        };
        if (mode.equals("server")) {
            labels.add("Change the server address");
            actions.add(this::askServer);
            labels.add("Use this phone instead");
            actions.add(this::showSetup);
        } else {
            labels.add("Load budget.db from my computer");
            actions.add(this::askImport);
            if (mode.equals("phone")) {
                labels.add("Save a copy of my data");
                actions.add(this::askExport);
            }
            labels.add("Connect to my server");
            actions.add(this::askServer);
        }
        new AlertDialog.Builder(this)
                .setTitle(now)
                .setItems(labels.toArray(new String[0]), (d, i) -> actions.get(i).run())
                .setNegativeButton("Close", null)
                .show();
    }

    private void showPane(String title, String text, List<Button> buttons) {
        pane.removeAllViews();
        TextView t = new TextView(this);
        t.setText(title);
        t.setTextSize(26);
        t.setTextColor(getColor(R.color.text));
        t.setGravity(Gravity.CENTER);
        pane.addView(t);
        TextView m = new TextView(this);
        m.setText(text);
        m.setTextSize(16);
        m.setTextColor(getColor(R.color.muted));
        m.setGravity(Gravity.CENTER);
        m.setTextIsSelectable(true);
        m.setPadding(0, dp(12), 0, dp(20));
        pane.addView(m);
        for (Button b : buttons) {
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            p.topMargin = dp(6);
            pane.addView(b, p);
        }
        paneScroll.setVisibility(View.VISIBLE);
    }

    private Button button(String label, Runnable action) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setMinHeight(dp(52));
        b.setOnClickListener(v -> action.run());
        return b;
    }

    private void showError(String title, String text) {
        showPane(title, text, List.of(
                button("Try again", this::open),
                button(getString(R.string.options), this::showOptions)));
    }

    // ---------- the page ----------

    private void setUpWebView() {
        web.setBackgroundColor(getColor(R.color.surface));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        // Budget's Settings page looks for this name to offer a "Phone app options" button.
        s.setUserAgentString(s.getUserAgentString() + " BudgetAndroid");
        web.setWebChromeClient(new WebChromeClient()); // makes confirm() dialogs work
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = String.valueOf(uri.getScheme());
                if (scheme.equals("budget-app")) {
                    if (request.isForMainFrame() && request.hasGesture()) showOptions();
                    return true;
                }
                if (base != null && sameOrigin(uri, Uri.parse(base))) return false;
                // Anything else, such as the SimpleFIN site, opens in the browser.
                if (scheme.equals("https") || scheme.equals("http") || scheme.equals("mailto")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (ActivityNotFoundException ignored) {
                    }
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (clearHistory) {
                    clearHistory = false;
                    view.clearHistory();
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) pageFailed(String.valueOf(error.getDescription()));
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
                pageFailed("Its security certificate isn't trusted by this phone.");
            }
        });
    }

    private static boolean sameOrigin(Uri a, Uri b) {
        return String.valueOf(a.getScheme()).equalsIgnoreCase(String.valueOf(b.getScheme()))
                && String.valueOf(a.getHost()).equalsIgnoreCase(String.valueOf(b.getHost()))
                && a.getPort() == b.getPort();
    }

    private void load(String url) {
        base = url;
        clearHistory = true;
        paneScroll.setVisibility(View.GONE);
        web.loadUrl(url + "/");
    }

    private void pageFailed(String reason) {
        if (prefs.getString("mode", "").equals("server")) {
            showError("Can't reach your server", base + "\n\n" + reason
                    + "\n\nCheck that the server is on, and that this phone is on the same Wi-Fi or has Tailscale turned on.");
        } else {
            showError("Budget stopped", reason);
        }
    }

    // ---------- running on this phone ----------

    private void usePhone() {
        prefs.edit().putString("mode", "phone").apply();
        open();
    }

    private void startPhone() {
        showPane("💸 Budget", "Starting…", List.of());
        ServiceConnection c = new ServiceConnection() {
            @Override
            public void onServiceConnected(ComponentName name, IBinder binder) {
                Parcel data = Parcel.obtain();
                Parcel reply = Parcel.obtain();
                try {
                    binder.transact(NodeService.GET_ADDRESS, data, reply, 0);
                    port = reply.readInt();
                    key = reply.readString();
                } catch (Exception e) {
                    return; // it just stopped; onServiceDisconnected follows
                } finally {
                    data.recycle();
                    reply.recycle();
                }
                node = binder;
                waitUntilReady(this);
            }

            @Override
            public void onServiceDisconnected(ComponentName name) {
                if (connection != this) return;
                boolean wasReady = ready;
                disconnect();
                // Android may stop it to free memory: just start again. If it never got going, say why.
                if (wasReady) startPhone();
                else startFailed();
            }
        };
        connection = c;
        bindService(new Intent(this, NodeService.class), c, BIND_AUTO_CREATE);
    }

    private void waitUntilReady(ServiceConnection c) {
        String url = "http://127.0.0.1:" + port;
        String cookie = "budget_key=" + key;
        background.execute(() -> {
            for (int i = 0; i < 300 && connection == c; i++) {
                if (isBudget(url, cookie)) {
                    runOnUiThread(() -> {
                        if (connection != c) return;
                        ready = true;
                        CookieManager.getInstance().setCookie(url, cookie + "; Path=/; HttpOnly; SameSite=Strict",
                                ok -> {
                                    if (connection == c) load(url);
                                });
                    });
                    return;
                }
                try {
                    Thread.sleep(200);
                } catch (InterruptedException e) {
                    return;
                }
            }
            runOnUiThread(() -> {
                if (connection == c) startFailed();
            });
        });
    }

    private void startFailed() {
        String detail = "";
        try {
            detail = "\n\n" + new String(Files.readAllBytes(NodeService.errorFile(this).toPath()), StandardCharsets.UTF_8);
        } catch (IOException ignored) {
        }
        disconnect();
        showError("Budget couldn't start", "Your data is still on this phone." + detail);
    }

    private void disconnect() {
        ServiceConnection c = connection;
        connection = null;
        node = null;
        ready = false;
        if (c != null) unbindService(c);
    }

    /** Stop the server process and wait until it's gone. Call from the background, after disconnect(). */
    private static void stopNode(IBinder binder) throws InterruptedException {
        if (binder == null) return;
        Parcel data = Parcel.obtain();
        try {
            binder.transact(NodeService.STOP, data, null, IBinder.FLAG_ONEWAY);
        } catch (Exception ignored) {
        } finally {
            data.recycle();
        }
        for (int i = 0; i < 100 && binder.isBinderAlive(); i++) Thread.sleep(50);
    }

    // ---------- connecting to a server ----------

    private void askServer() {
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setSingleLine();
        input.setHint("192.168.1.20:3000");
        input.setText(prefs.getString("server", ""));
        FrameLayout box = new FrameLayout(this);
        box.setPadding(dp(20), dp(8), dp(20), 0);
        box.addView(input);
        new AlertDialog.Builder(this)
                .setTitle("Server address")
                .setMessage("The address you'd open in a browser. Port 3000 is used if you leave it out.")
                .setView(box)
                .setPositiveButton("Connect", (d, w) -> connect(input.getText().toString()))
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void connect(String typed) {
        String url = serverUrl(typed);
        if (url == null) {
            alert("That address doesn't look right", "It should look like 192.168.1.20:3000 or http://myserver:3000");
            return;
        }
        Toast.makeText(this, "Connecting…", Toast.LENGTH_SHORT).show();
        background.execute(() -> {
            boolean found = isBudget(url, null);
            runOnUiThread(() -> {
                if (isDestroyed()) return;
                if (!found) {
                    alert("Budget wasn't found there", url + "\n\nCheck the address, that the server is on, and that this "
                            + "phone is on the same Wi-Fi or has Tailscale turned on.");
                    return;
                }
                prefs.edit().putString("mode", "server").putString("server", url).apply();
                open();
            });
        });
    }

    /** "myserver" -> http://myserver:3000. An address typed with http(s):// keeps its own port. */
    static String serverUrl(String typed) {
        String s = typed.trim();
        boolean hasScheme = s.matches("(?i)https?://.*");
        try {
            URL u = new URL(hasScheme ? s : "http://" + s);
            if (u.getHost().isEmpty() || u.getHost().contains(" ") || u.getUserInfo() != null) return null;
            int p = u.getPort() == -1 && !hasScheme ? 3000 : u.getPort();
            return u.getProtocol().toLowerCase() + "://" + u.getHost() + (p == -1 ? "" : ":" + p);
        } catch (IOException e) {
            return null;
        }
    }

    private static boolean isBudget(String url, String cookie) {
        try {
            HttpURLConnection c = get(url + "/api/status", cookie, 5000);
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                NodeService.copy(in, out);
                return out.toString("UTF-8").contains("\"app\":\"budget\"");
            } finally {
                c.disconnect();
            }
        } catch (IOException e) {
            return false;
        }
    }

    private static HttpURLConnection get(String url, String cookie, int timeout) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(timeout);
        c.setReadTimeout(timeout);
        if (cookie != null) c.setRequestProperty("Cookie", cookie);
        return c;
    }

    // ---------- moving data ----------

    private void askImport() {
        if (!NodeService.database(this).exists()) {
            pickImport();
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Replace the budget on this phone?")
                .setMessage("Everything in the file you pick replaces what's on this phone now. Changes made only on this phone will be lost.")
                .setPositiveButton("Pick a file", (d, w) -> pickImport())
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void pickImport() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        launch(i, PICK_IMPORT);
    }

    private void askExport() {
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, "budget.db");
        launch(i, PICK_EXPORT);
    }

    private void launch(Intent i, int code) {
        try {
            startActivityForResult(i, code);
        } catch (ActivityNotFoundException e) {
            alert("No file picker", "This phone doesn't have an app for choosing files.");
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        if (request == PICK_IMPORT) importFrom(uri);
        if (request == PICK_EXPORT) exportTo(uri);
    }

    private void importFrom(Uri uri) {
        background.execute(() -> {
            File temp = new File(NodeService.dir(this), "import.tmp");
            try {
                Files.createDirectories(temp.getParentFile().toPath());
                try (InputStream in = getContentResolver().openInputStream(uri); FileOutputStream out = new FileOutputStream(temp)) {
                    NodeService.copy(in, out);
                    out.getFD().sync();
                }
                check(temp);
            } catch (Exception e) {
                discard(temp);
                runOnUiThread(() -> alert("That file can't be used",
                        "Pick the budget.db file from your computer. Nothing on this phone was changed."));
                return;
            }
            runOnUiThread(() -> {
                if (isDestroyed()) return;
                IBinder old = node;
                disconnect();
                showPane("💸 Budget", "Loading your budget…", List.of());
                background.execute(() -> {
                    try {
                        stopNode(old);
                    } catch (InterruptedException e) {
                        return;
                    }
                    // Put in place by NodeService as it starts, when nothing has the old one open.
                    boolean ok = temp.renameTo(NodeService.pendingImport(this));
                    runOnUiThread(() -> {
                        if (isDestroyed()) return;
                        if (!ok) alert("That didn't work", "The file couldn't be saved. Nothing on this phone was changed.");
                        if (ok) prefs.edit().putString("mode", "phone").apply();
                        open();
                    });
                });
            });
        });
    }

    /** Throws unless the file is an undamaged Budget database. */
    private static void check(File file) throws IOException {
        try (SQLiteDatabase db = SQLiteDatabase.openDatabase(file.getPath(), null, SQLiteDatabase.OPEN_READWRITE, bad -> {
        })) {
            if (!"ok".equals(first(db, "PRAGMA quick_check"))) throw new IOException("damaged");
            if (!"3".equals(first(db, "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name IN ('bills', 'income', 'payments')")))
                throw new IOException("not a Budget database");
            first(db, "PRAGMA journal_mode = DELETE"); // the phone's SQLite can't use write-ahead logging
        }
    }

    private static String first(SQLiteDatabase db, String sql) {
        try (Cursor c = db.rawQuery(sql, null)) {
            return c.moveToFirst() ? c.getString(0) : null;
        }
    }

    private static void discard(File temp) {
        for (String suffix : new String[]{"", "-journal", "-wal", "-shm"}) new File(temp.getPath() + suffix).delete();
    }

    private void exportTo(Uri uri) {
        background.execute(() -> {
            try {
                // The server may be starting again if Android closed Budget behind the file picker.
                for (int i = 0; i < 150 && !ready; i++) Thread.sleep(200);
                HttpURLConnection c = get("http://127.0.0.1:" + port + "/api/backup", "budget_key=" + key, 30_000);
                try (InputStream in = c.getInputStream(); OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    NodeService.copy(in, out);
                } finally {
                    c.disconnect();
                }
                runOnUiThread(() -> Toast.makeText(this, "Copy saved", Toast.LENGTH_LONG).show());
            } catch (Exception e) {
                runOnUiThread(() -> alert("The copy wasn't saved", "Try again, or pick another folder."));
            }
        });
    }

    // ---------- helpers ----------

    private void alert(String title, String text) {
        if (isDestroyed()) return;
        new AlertDialog.Builder(this).setTitle(title).setMessage(text).setPositiveButton("OK", null).show();
    }

    private static ViewGroup.LayoutParams match() {
        return new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
    }

    private int dp(int n) {
        return Math.round(n * getResources().getDisplayMetrics().density);
    }
}
