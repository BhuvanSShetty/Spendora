package in.bhuvans.spendora.capture;

import org.json.JSONObject;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

final class CaptureClient {
    static final String API = "https://spendora-api-o1r0.onrender.com";
    static final String REVIEW = "https://spendora-web-5zc5.onrender.com/review";
    static final String SETTINGS = "https://spendora-web-5zc5.onrender.com/connections";
    static Result post(String path, String token, JSONObject body, String eventId) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(API + path).openConnection();
        try {
            connection.setRequestMethod("POST"); connection.setConnectTimeout(30000); connection.setReadTimeout(30000);
            connection.setInstanceFollowRedirects(false);
            connection.setRequestProperty("Authorization", "Bearer " + token);
            connection.setRequestProperty("Content-Type", "application/json");
            if (eventId != null) connection.setRequestProperty("Idempotency-Key", eventId);
            connection.setDoOutput(true);
            try (OutputStream out = connection.getOutputStream()) { out.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
            int status = connection.getResponseCode();
            String response = "";
            if (status >= 200 && status < 300) try (java.io.InputStream in = connection.getInputStream(); java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream()) {
                byte[] chunk = new byte[1024]; int n; while ((n = in.read(chunk)) != -1 && buf.size() < 16384) buf.write(chunk, 0, n);
                response = buf.toString("UTF-8");
            }
            return new Result(status, response);
        } finally { connection.disconnect(); }
    }
    static final class Result { final int status; final String body; Result(int s, String b) { status = s; body = b; } }
}
