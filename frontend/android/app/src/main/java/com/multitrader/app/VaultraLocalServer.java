package com.multitrader.app;

import android.content.Context;
import android.content.res.AssetManager;
import android.util.Log;

import com.chaquo.python.PyObject;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Extracts embedded backend assets (only on APK version/bundle updates while preserving
 * writable user DBs) and boots FastAPI/Uvicorn cleanly on 127.0.0.1:8001.
 */
public final class VaultraLocalServer {
    private static final String TAG = "VaultraLocalServer";
    private static final ExecutorService BOOT_EXECUTOR = Executors.newSingleThreadExecutor();
    private static final Set<String> PRESERVE_IF_PRESENT = new HashSet<>(Arrays.asList(
            "data/instruments.db",
            "data/vaultra_state.db",
            "data/ohlcv_cache.db"
    ));
    private static volatile boolean bootScheduled = false;

    private VaultraLocalServer() {}

    public static synchronized void ensureStarted(Context context) {
        if (bootScheduled) {
            return;
        }
        bootScheduled = true;
        final Context appContext = context.getApplicationContext();
        BOOT_EXECUTOR.execute(() -> {
            try {
                File filesDir = appContext.getFilesDir();
                File backendDir = new File(filesDir, "vaultra_backend");
                extractBackendBundle(appContext.getAssets(), backendDir);

                if (!Python.isStarted()) {
                    Python.start(new AndroidPlatform(appContext));
                }
                Python py = Python.getInstance();
                PyObject runner = py.getModule("vaultra_android_runner");
                PyObject state = runner.callAttr(
                        "start_server",
                        filesDir.getAbsolutePath(),
                        backendDir.getAbsolutePath(),
                        8001
                );
                Log.i(TAG, "Embedded FastAPI server state: " + state);
            } catch (Throwable t) {
                Log.e(TAG, "Failed to start embedded Python backend", t);
            }
        });
    }

    private static String readAssetString(AssetManager assets, String name) throws IOException {
        try (InputStream in = assets.open(name);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
            }
            return out.toString(StandardCharsets.UTF_8.name());
        }
    }

    private static void extractBackendBundle(AssetManager assets, File backendDir) throws IOException {
        String manifestJson = readAssetString(assets, "vaultra_backend.manifest.json");
        String bundleHash = extractJsonField(manifestJson, "bundle_hash");
        File stampFile = new File(backendDir, ".bundle_hash");
        if (!bundleHash.isEmpty() && stampFile.isFile()) {
            String existing = new String(Files.readAllBytes(stampFile.toPath()), StandardCharsets.UTF_8).trim();
            if (bundleHash.equals(existing)) {
                return;
            }
        }

        if (!backendDir.exists() && !backendDir.mkdirs()) {
            throw new IOException("Could not create backend dir: " + backendDir);
        }
        String canonicalRoot = backendDir.getCanonicalPath() + File.separator;
        byte[] buffer = new byte[32768];

        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(assets.open("vaultra_backend.zip")))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                if (entry.isDirectory()) {
                    zis.closeEntry();
                    continue;
                }
                String relName = entry.getName().replace('\\', '/');
                while (relName.startsWith("/")) {
                    relName = relName.substring(1);
                }
                File outFile = new File(backendDir, relName);
                String canonicalOut = outFile.getCanonicalPath();
                if (!canonicalOut.startsWith(canonicalRoot)) {
                    throw new IOException("Blocked zip path traversal entry: " + relName);
                }
                if (PRESERVE_IF_PRESENT.contains(relName) && outFile.isFile() && outFile.length() > 0) {
                    zis.closeEntry();
                    continue;
                }
                File parent = outFile.getParentFile();
                if (parent != null && !parent.exists() && !parent.mkdirs()) {
                    throw new IOException("Could not create dir: " + parent);
                }
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    int len;
                    while ((len = zis.read(buffer)) > 0) {
                        fos.write(buffer, 0, len);
                    }
                }
                zis.closeEntry();
            }
        }

        if (!bundleHash.isEmpty()) {
            try (FileOutputStream fos = new FileOutputStream(stampFile)) {
                fos.write(bundleHash.getBytes(StandardCharsets.UTF_8));
            }
        }
        Log.i(TAG, "Extracted Vaultra backend bundle hash=" + bundleHash);
    }

    private static String extractJsonField(String json, String key) {
        String needle = "\"" + key + "\"";
        int k = json.indexOf(needle);
        if (k < 0) return "";
        int colon = json.indexOf(':', k + needle.length());
        if (colon < 0) return "";
        int q1 = json.indexOf('"', colon + 1);
        if (q1 < 0) return "";
        int q2 = json.indexOf('"', q1 + 1);
        return q2 > q1 ? json.substring(q1 + 1, q2).trim() : "";
    }
}
