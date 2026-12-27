// SPDX-License-Identifier: GPL-3.0-only
package io.github.shioend.motionflow;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.*;

// Loopback only. JSON-RPC is handled by the current editor, never by an eval bridge.
final class McpServer implements Closeable {
    interface Handler { String respond(String body) throws Exception; }
    static final int PORT = 39712;
    static final String URL = "http://127.0.0.1:" + PORT + "/mcp";
    private final Handler handler;
    private final ServerSocket listener;
    private final ThreadPoolExecutor pool = new ThreadPoolExecutor(0, 4, 10, TimeUnit.SECONDS, new SynchronousQueue<>());
    private final Set<Socket> open = ConcurrentHashMap.newKeySet();
    final String token;
    McpServer(Handler handler) throws IOException {
        this.handler = handler;
        byte[] key = new byte[24];
        new SecureRandom().nextBytes(key);
        token = Base64.getUrlEncoder().withoutPadding().encodeToString(key);
        listener = new ServerSocket(PORT, 4, InetAddress.getByName("127.0.0.1"));
    }
    void start() {
        new Thread(() -> {
            while (!listener.isClosed()) {
                try {
                    Socket s = listener.accept();
                    open.add(s);
                    try { pool.execute(() -> serve(s)); }
                    catch (RejectedExecutionException busy) { open.remove(s); s.close(); }
                } catch (IOException e) { break; }
            }
        }, "MotionFlow MCP").start();
    }
    static String line(InputStream in) throws IOException {
        StringBuilder text = new StringBuilder();
        for (int i = 0; i < 2048; i++) {
            int c = in.read();
            if (c == '\r' && in.read() == '\n') return text.toString();
            if (c < 32 || c > 126) throw new IOException();
            text.append((char)c);
        }
        throw new IOException();
    }
    private void serve(Socket socket) {
        try (Socket s = socket; DataInputStream in = new DataInputStream(new BufferedInputStream(s.getInputStream()))) {
            s.setSoTimeout(5000);
            OutputStream out = s.getOutputStream();
            String[] request = line(in).split(" ");
            if (request.length != 3 || !"/mcp".equals(request[1])) { send(out,404,""); return; }
            Map<String,String> headers = new HashMap<>();
            for (int n = 0; ; n++) {
                String h = line(in);
                if (h.isEmpty()) break;
                int k = h.indexOf(':');
                if (n > 40 || k < 1 || headers.put(h.substring(0,k).toLowerCase(Locale.US), h.substring(k+1).trim()) != null) {
                    send(out,400,""); return;
                }
            }
            String host = headers.get("host");
            if (headers.containsKey("origin") || !(("127.0.0.1:"+PORT).equals(host) || ("localhost:"+PORT).equals(host))) {
                send(out,403,""); return;
            }
            if (!MessageDigest.isEqual(("Bearer "+token).getBytes(StandardCharsets.UTF_8),
                    headers.getOrDefault("authorization","").getBytes(StandardCharsets.UTF_8))) {
                send(out,401,""); return;
            }
            if (!"POST".equals(request[0])) { send(out,405,""); return; }
            if (!headers.getOrDefault("content-type","").split(";")[0].trim().equalsIgnoreCase("application/json")
                    || headers.containsKey("transfer-encoding")) { send(out,415,""); return; }
            String protocol = headers.get("mcp-protocol-version");
            if (protocol != null && !Arrays.asList("2025-03-26","2025-06-18","2025-11-25").contains(protocol)) {
                send(out,400,""); return;
            }
            int size;
            try { size = Integer.parseInt(headers.getOrDefault("content-length","")); }
            catch (NumberFormatException e) { send(out,411,""); return; }
            if (size < 1 || size > 32768) { send(out,413,""); return; }
            byte[] buf = new byte[size];
            in.readFully(buf);
            try {
                String reply = handler.respond(new String(buf,StandardCharsets.UTF_8));
                send(out,reply.isEmpty()?202:200,reply);
            } catch (Exception e) { send(out,503,""); }
        } catch (IOException ignored) {
        } finally { open.remove(socket); }
    }
    private static void send(OutputStream out, int status, String text) throws IOException {
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        String headers = "HTTP/1.1 "+status+(status==200?" OK":status==202?" Accepted":" Error")+
            "\r\nConnection: close\r\nCache-Control: no-store\r\nContent-Type: application/json\r\n"+
            (status==405?"Allow: POST\r\n":status==401?"WWW-Authenticate: Bearer\r\n":"")+
            "Content-Length: "+bytes.length+"\r\n\r\n";
        out.write(headers.getBytes(StandardCharsets.US_ASCII));
        out.write(bytes);
        out.flush();
    }
    @Override public void close() {
        try { listener.close(); } catch (IOException ignored) {}
        pool.shutdownNow();
        for (Socket s : open) try { s.close(); } catch (IOException ignored) {}
    }
}
