// SPDX-License-Identifier: GPL-3.0-only
package io.github.shioend.motionflow;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.text.InputType;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

// Secrets stay in the activity. There is no JavascriptInterface, arbitrary URL or file access.
final class AssistantBridge {
    private final Activity activity;
    private final WebMessagePort port;
    private final ExecutorService network = Executors.newSingleThreadExecutor();
    private final ConcurrentMap<String, CompletableFuture<String>> pending = new ConcurrentHashMap<>();
    private volatile McpServer server;
    private volatile HttpsURLConnection connection;
    private volatile int generation;
    private volatile int cloudJob;
    private String model, apiKey;
    private boolean gemini, closed;
    private AlertDialog dialog;

    AssistantBridge(Activity activity, WebView web, String origin) {
        this.activity = activity;
        WebMessagePort[] ports = web.createWebMessageChannel();
        port = ports[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort p, WebMessage message) {
                String raw = message.getData();
                if (closed || raw == null || raw.length() > 180000) return;
                try { handle(new JSONObject(raw)); } catch (JSONException ignored) {}
            }
        });
        web.postWebMessage(new WebMessage("motionflow-assistant",new WebMessagePort[]{ports[1]}), Uri.parse(origin));
    }

    private void send(String type, String id, String data) {
        if (closed || activity.isDestroyed()) return;
        try {
            JSONObject m = new JSONObject().put("type",type).put("id",id).put("data",data);
            port.postMessage(new WebMessage(m.toString()));
        } catch (JSONException | IllegalStateException ignored) {}
    }
    private void handle(JSONObject m) throws JSONException {
        String id = m.optString("id");
        boolean th = m.optBoolean("th");
        switch (m.getString("type")) {
            case "configure": if (dialog==null) configure(th); break;
            case "forget": cancelCloud(); apiKey=null; model=null; send("provider","",""); break;
            case "cloud": request(id,m); break;
            case "abort": cancelCloud(); break;
            case "pair": if (server==null && dialog==null) pair(th); break;
            case "unpair": stopMcp(); break;
            case "response":
                CompletableFuture<String> waiting = pending.get(id);
                if (waiting!=null) waiting.complete(m.getString("data"));
                break;
        }
    }
    private void show(AlertDialog value) {
        dialog = value;
        value.setOnDismissListener(d -> dialog=null);
        value.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        value.show();
    }
    private void configure(boolean th) {
        LinearLayout form = new LinearLayout(activity);
        form.setOrientation(LinearLayout.VERTICAL);
        int pad=(int)(20*activity.getResources().getDisplayMetrics().density);
        form.setPadding(pad, pad/2, pad, 0);
        Spinner provider = new Spinner(activity);
        provider.setAdapter(new ArrayAdapter<String>(activity,android.R.layout.simple_spinner_dropdown_item,
            new String[]{"OpenAI", "Google Gemini"}));
        provider.setSelection(gemini?1:0);
        EditText name = new EditText(activity), key = new EditText(activity);
        name.setSingleLine(); name.setText(model);
        name.setHint(th?"ชื่อโมเดลจากผู้ให้บริการ":"Provider model ID");
        key.setSingleLine(); key.setHint("API key");
        key.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
        key.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        TextView note = new TextView(activity);
        note.setText(th?"เก็บคีย์ในหน่วยความจำจนปิดแอป ส่งเฉพาะคำสั่งและข้อมูลเวลาเลเยอร์เมื่อใช้คลาวด์ อาจมีค่าบริการ":
          "Key held in memory until the activity closes. Cloud sends your prompt and layer timing metadata. Provider charges may apply.");
        form.addView(provider); form.addView(name); form.addView(key); form.addView(note);
        ScrollView scroll=new ScrollView(activity);scroll.addView(form);
        AlertDialog d = new AlertDialog.Builder(activity).setTitle("MotionFlow • Cloud AI").setView(scroll)
                .setNegativeButton(android.R.string.cancel,null).setPositiveButton(android.R.string.ok,null).create();
        show(d);
        d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String n=name.getText().toString().trim(), secret=key.getText().toString().trim();
            if (!n.matches("[a-zA-Z0-9._:/-]{1,120}")) { name.setError("Model ID"); return; }
            if (!secret.matches("[!-~]{8,512}")) {key.setError("API key");return;}
            cancelCloud(); model=n; apiKey=secret; gemini=provider.getSelectedItemPosition()==1;
            key.setText(""); d.dismiss();
            send("provider","",(gemini?"Gemini":"OpenAI")+" · "+model);
        });
    }
    private void cancelCloud() {
        cloudJob++;
        HttpsURLConnection c=connection;
        if (c!=null) new Thread(c::disconnect).start();
    }
    private void request(String id, JSONObject m) throws JSONException {
        if (apiKey==null) {send("error",id,"key");return;}
        String prompt=m.getString("prompt"), rules=m.getString("rules");
        JSONObject context=m.getJSONObject("context");
        if (prompt.length()>1400 || rules.length()>3000 || context.toString().length()>32000) {
            send("error",id,"size"); return;
        }
        String endpoint=gemini?"https://generativelanguage.googleapis.com/v1beta/openai/chat/completions":
            "https://api.openai.com/v1/chat/completions";
        JSONArray messages = new JSONArray()
            .put(new JSONObject().put("role","system").put("content",rules))
            .put(new JSONObject().put("role","user").put("content",new JSONObject().put("timeline",context).put("request",prompt).toString()));
        byte[] body = new JSONObject().put("model",model).put("messages",messages)
            .put("response_format",new JSONObject().put("type","json_object")).toString().getBytes(StandardCharsets.UTF_8);
        final String secret=apiKey;
        final int job=++cloudJob;
        network.execute(() -> {
            HttpsURLConnection c=null;
            try {
                if (job!=cloudJob) return;
                c=(HttpsURLConnection)new URL(endpoint).openConnection();
                connection=c;
                if (job!=cloudJob) return;
                c.setConnectTimeout(12000); c.setReadTimeout(30000); c.setInstanceFollowRedirects(false);
                c.setRequestMethod("POST"); c.setRequestProperty("Content-Type","application/json");
                c.setRequestProperty("Authorization","Bearer "+secret);
                c.setDoOutput(true); c.setFixedLengthStreamingMode(body.length);
                try (OutputStream out=c.getOutputStream()) {out.write(body);}
                int code=c.getResponseCode();
                if (code!=200) {
                    activity.runOnUiThread(()->{if(job==cloudJob)send("error",id,"HTTP "+code);});return;
                }
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                try (InputStream in=c.getInputStream()) {
                    byte[] buf=new byte[4096]; int n;
                    while ((n=in.read(buf))!=-1) {
                        if (bytes.size()+n>131072)throw new IOException();
                        bytes.write(buf,0,n);
                    }
                }
                String reply=new JSONObject(bytes.toString("UTF-8")).getJSONArray("choices").getJSONObject(0)
                    .getJSONObject("message").getString("content");
                activity.runOnUiThread(()->{if(job==cloudJob)send("plan",id,reply);});
            } catch (Exception e) {
                activity.runOnUiThread(()->{if(job==cloudJob)send("error",id,"network");});
            } finally { if(c!=null)c.disconnect();connection=null; }
        });
    }

    private void pair(boolean th) {
        show(new AlertDialog.Builder(activity).setTitle("MotionFlow MCP")
            .setMessage(McpServer.URL+"\n\n"+(th?
            "อนุญาตให้แอปที่มีโทเคนดูเวลาเลเยอร์และเสนอการตัดต่อในโปรเจกต์นี้เท่านั้น ตรวจงานก่อนใช้ทุกครั้ง ระบบจะหยุดเมื่อออกจากแอป":
            "Clients with the token can read layer timing and propose edits in this project. Review each edit on the phone. Stops when the app leaves the foreground."))
            .setNegativeButton(android.R.string.cancel,null)
            .setPositiveButton(th?"เปิด MCP":"Start MCP",(d,w)->activity.getWindow().getDecorView().post(()->startMcp(th))).create());
    }
    private void startMcp(boolean th) {
        if (closed || server!=null || activity.isFinishing() || activity.isDestroyed())return;
        try {
            final int session=++generation;
            server=new McpServer(body -> {
                String id=java.util.UUID.randomUUID().toString();
                CompletableFuture<String> future=new CompletableFuture<>();
                pending.put(id,future);
                try {
                    activity.runOnUiThread(()->{if(generation==session)send("rpc",id,body);});
                    return future.get(55, TimeUnit.SECONDS);
                } finally {
                    pending.remove(id);
                    if (!future.isDone())activity.runOnUiThread(()->send("timeout",id,""));
                }
            });
            server.start();
            send("paired","",McpServer.URL);
            String token=server.token;
            TextView view=new TextView(activity);
            view.setPadding(45,30,45,15);view.setTextIsSelectable(true);
            view.setText(McpServer.URL+"\n\nAuthorization: Bearer "+token+"\n\n"+
                (th?"เก็บโทเคนเป็นความลับ ใช้ได้เฉพาะรอบนี้":"Keep this one-session token private."));
            show(new AlertDialog.Builder(activity).setTitle("MCP • 127.0.0.1").setView(view)
                .setNegativeButton(android.R.string.ok,null).setPositiveButton(th?"คัดลอกโทเคน":"Copy token",(d,w)->{
                    if(server==null||server.token!=token)return;
                    ClipData clip=ClipData.newPlainText("MotionFlow MCP",token);
                    if(android.os.Build.VERSION.SDK_INT>=33){
                        android.os.PersistableBundle extras=new android.os.PersistableBundle();
                        extras.putBoolean("android.content.extra.IS_SENSITIVE",true);
                        clip.getDescription().setExtras(extras);
                    }
                    activity.getSystemService(ClipboardManager.class).setPrimaryClip(clip);
                }).create());
        } catch(IOException e) {send("pairError","","");}
    }
    private void stopMcp() {
        generation++;
        if(server!=null){server.close();server=null;}
        for(CompletableFuture<String> p:pending.values())p.cancel(true);
        pending.clear();
        send("paired","","");
    }
    void suspend() {
        if(dialog!=null)dialog.dismiss();
        stopMcp(); cancelCloud();
    }
    void close() {
        closed=true;suspend();apiKey=null;
        network.shutdownNow(); port.close();
    }
}
