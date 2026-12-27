package io.github.shioend.motionflow;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.*;
import android.util.Base64;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.*;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final int PICK = 10, SAVE = 11;
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ROOT = "https://" + HOST + "/";
    private WebView web;
    private AssistantBridge assistant;
    private ValueCallback<Uri[]> picker;
    private final HandlerThread io = new HandlerThread("MotionFlow export");
    private Handler worker;
    private WebMessagePort channel;
    private OutputStream output;
    private boolean choosing;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        io.start();
        worker = new Handler(io.getLooper());
        FrameLayout frame = new FrameLayout(this);
        frame.setFitsSystemWindows(true);
        frame.setBackgroundColor(0xff080b11);
        web = new WebView(this);
        web.setBackgroundColor(0xff080b11);
        frame.addView(web);
        setContentView(frame);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!HOST.equals(url.getHost())) return null;
                String path = url.getPath();
                if ("/".equals(path)) path = "/index.html";
                if (path != null && path.matches("/(index[.]html|downloads[.]js|manifest[.]webmanifest|(assets|icons)/[A-Za-z0-9_./-]+)") && !path.contains("..")) {
                    try {
                        String type = mime(path);
                        String encoding = type.startsWith("image/") ? null : "UTF-8";
                        return new WebResourceResponse(type, encoding, 200, "OK",
                            Collections.singletonMap("Cache-Control", "no-store"),
                            getAssets().open(path.substring(1)));
                    } catch (IOException ignored) { }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!request.isForMainFrame()) return true;
                if (ROOT.equals(uri.toString()) || (ROOT + "index.html").equals(uri.toString())) return false;
                if ("https".equals(uri.getScheme()) && request.hasGesture()) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (RuntimeException e) { notifyUser("Cannot open link"); }
                }
                return true;
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (!(ROOT + "index.html").equals(url)) return;
                if (assistant != null) assistant.close();
                assistant = new AssistantBridge(MainActivity.this,view,ROOT);
                if (channel != null) return;
                WebMessagePort[] pair = view.createWebMessageChannel();
                channel = pair[0];
                channel.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                    @Override public void onMessage(WebMessagePort port, WebMessage message) {
                        receive(message.getData());
                    }
                }, worker);
                view.postWebMessage(new WebMessage("motionflow-save", new WebMessagePort[]{pair[1]}), Uri.parse(ROOT));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(intent, PICK); }
                catch (RuntimeException e) { picker = null; callback.onReceiveValue(null); }
                return true;
            }
        });
        web.loadUrl(ROOT + "index.html");
    }

    private static String mime(String path) {
        if (path.endsWith(".js")) return "application/javascript";
        if (path.endsWith(".webmanifest")) return "application/manifest+json";
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".omproj")) return "application/octet-stream";
        String value = MimeTypeMap.getSingleton().getMimeTypeFromExtension(
            path.substring(path.lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT));
        return value == null ? "application/octet-stream" : value;
    }

    // This worker can only write to the document chosen in the system dialog.
    private void receive(String data) {
        if (data == null || choosing) return;
        if (data.startsWith("save:") && output == null) {
            String name = data.substring(5).replaceAll("[/\\\\\\p{Cntrl}]", "_");
            if (name.length() > 180) name = name.substring(name.length() - 180);
            choosing = true;
            Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mime(name)).putExtra(Intent.EXTRA_TITLE, name);
            runOnUiThread(() -> {
                try { startActivityForResult(create, SAVE); }
                catch (RuntimeException e) { worker.post(() -> finishSave("error")); }
            });
        } else if (output != null) {
            if ("end".equals(data)) { finishSave("done"); return; }
            try {
                if (!data.startsWith("chunk:") || data.length() > 262150) throw new IOException();
                output.write(Base64.decode(data.substring(6), Base64.NO_WRAP));
                reply("next");
            } catch (IOException | RuntimeException e) { finishSave("error"); }
        }
    }

    private void reply(String message) {
        if (!isDestroyed()) channel.postMessage(new WebMessage(message));
    }
    private void finishSave(String result) {
        choosing = false;
        try { if (output != null) output.close(); }
        catch (IOException e) { result = "error"; }
        output = null;
        reply(result);
        if (!"cancel".equals(result)) notifyUser("done".equals(result) ? "File saved" : "Save failed");
    }
    private void notifyUser(String msg) {
        runOnUiThread(() -> Toast.makeText(this, msg, Toast.LENGTH_SHORT).show());
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == PICK && picker != null) {
            Uri[] files = null;
            if (result == RESULT_OK && data != null) {
                java.util.ArrayList<Uri> uris = new java.util.ArrayList<>();
                if (data.getClipData() != null) {
                    for (int i = 0; i < data.getClipData().getItemCount(); i++)
                        uris.add(data.getClipData().getItemAt(i).getUri());
                } else if (data.getData() != null) uris.add(data.getData());
                uris.removeIf(u -> u == null || !"content".equals(u.getScheme()));
                if (!uris.isEmpty()) files = uris.toArray(new Uri[0]);
            }
            picker.onReceiveValue(files);
            picker = null;
        } else if (code == SAVE && channel != null) {
            Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
            worker.post(() -> {
                if (!choosing) return;
                if (uri == null || !"content".equals(uri.getScheme())) { finishSave("cancel"); return; }
                choosing = false;
                try {
                    output = getContentResolver().openOutputStream(uri, "wt");
                    if (output == null) throw new IOException();
                    reply("next");
                } catch (IOException | RuntimeException e) { finishSave("error"); }
            });
        }
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("(()=>{const r=window.omsAppBackRouter;if(!r)return true;" +
            "if(r.handleInternalBack()){r.clearExitConfirm();return false;}" +
            "if(r.exitConfirmArmed())return true;r.armExitConfirm();return false})()", result -> {
            if ("true".equals(result)) finish();
        });
    }
    @Override protected void onStop() {
        if (assistant != null) assistant.suspend();
        super.onStop();
    }
    @Override protected void onDestroy() {
        if (assistant != null) assistant.close();
        if (picker != null) picker.onReceiveValue(null);
        worker.post(() -> {
            try { if (output != null) output.close(); } catch (IOException ignored) { }
            if (channel != null) channel.close();
        });
        io.quitSafely();
        web.destroy();
        super.onDestroy();
    }
}
