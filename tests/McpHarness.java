// SPDX-License-Identifier: GPL-3.0-only
package io.github.shioend.motionflow;

import java.io.*;
import java.util.Base64;
import static java.nio.charset.StandardCharsets.UTF_8;

// Exercise the APK's actual HTTP listener. Pipe JSON-RPC to the test WebView
// substitute through stdin/stdout. The temporary secret is never logged.
public final class McpHarness {
    public static void main(String[] args) throws Exception {
        BufferedReader input = new BufferedReader(new InputStreamReader(System.in, UTF_8));
        try (McpServer server = new McpServer(body -> {
            System.out.println(Base64.getEncoder().encodeToString(body.getBytes(UTF_8)));
            return new String(Base64.getDecoder().decode(input.readLine()), UTF_8);
        })) {
            server.start();
            System.out.println(server.token);
            Thread.currentThread().join();
        }
    }
}
