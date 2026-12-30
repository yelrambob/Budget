#include <jni.h>
#include <fcntl.h>
#include <unistd.h>
#include <cstring>
#include <string>
#include <vector>
#include "node.h"

// Runs Node.js until it exits. Can be called only once per process.
extern "C" JNIEXPORT jint JNICALL
Java_com_yelrambob_budget_NodeService_runNode(JNIEnv *env, jclass, jobjectArray args, jstring logFile) {
    const char *log = env->GetStringUTFChars(logFile, nullptr);
    int fd = open(log, O_WRONLY | O_CREAT | O_TRUNC, 0600);
    env->ReleaseStringUTFChars(logFile, log);
    if (fd >= 0) {
        dup2(fd, STDOUT_FILENO);
        dup2(fd, STDERR_FILENO);
        close(fd);
    }

    // Node needs its arguments next to each other in memory.
    std::vector<size_t> offsets;
    std::string joined;
    int argc = env->GetArrayLength(args);
    for (int i = 0; i < argc; i++) {
        auto arg = (jstring) env->GetObjectArrayElement(args, i);
        const char *chars = env->GetStringUTFChars(arg, nullptr);
        offsets.push_back(joined.size());
        joined.append(chars, strlen(chars) + 1);
        env->ReleaseStringUTFChars(arg, chars);
    }
    std::vector<char *> argv;
    for (size_t offset : offsets) argv.push_back(&joined[offset]);
    argv.push_back(nullptr);
    return node::Start(argc, argv.data());
}
