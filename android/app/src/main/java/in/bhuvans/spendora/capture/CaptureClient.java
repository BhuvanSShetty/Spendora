package in.bhuvans.spendora.capture;

import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

final class CaptureClient {
    static final String API = "https://spendora-api-o1r0.onrender.com";
    static final String WEB = "https://spendora-web-5zc5.onrender.com";
    static final String REVIEW = WEB + "/review";
    static Result post(String path, String token, JSONObject body, String eventId) throws Exception {
        return request("POST", path, token, body, eventId);
    }
    static Result signOut(String token) throws Exception { return request("DELETE", "/v1/android/session", token, null, null); }
    private static Result request(String method, String path, String token, JSONObject body, String eventId) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(API + path).openConnection();
        try {
            connection.setRequestMethod(method); connection.setConnectTimeout(30000); connection.setReadTimeout(30000);
            connection.setInstanceFollowRedirects(false);
            if (token != null && !token.isEmpty()) connection.setRequestProperty("Authorization", "Bearer " + token);
            if (path.startsWith("/v1/auth/")) connection.setRequestProperty("Origin", WEB);
            if (eventId != null) connection.setRequestProperty("Idempotency-Key", eventId);
            if (body != null) {
                connection.setRequestProperty("Content-Type", "application/json"); connection.setDoOutput(true);
                try (OutputStream out = connection.getOutputStream()) { out.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
            }
            int status = connection.getResponseCode(); String response = "";
            InputStream stream = status >= 200 && status < 300 ? connection.getInputStream() : connection.getErrorStream();
            if (stream != null) try (InputStream in = stream; ByteArrayOutputStream buf = new ByteArrayOutputStream()) {
                byte[] chunk = new byte[1024]; int n; while ((n = in.read(chunk)) != -1 && buf.size() < 16384) buf.write(chunk, 0, n);
                response = buf.toString("UTF-8");
            }
            return new Result(status, response);
        } finally { connection.disconnect(); }
    }
    static final class Result {
        final int status; final String body;
        Result(int s, String b) { status = s; body = b; }
        boolean success() { return status >= 200 && status < 300; }
        String error(String fallback) {
            try { return new JSONObject(body).getJSONObject("error").optString("message", fallback); }
            catch (Exception ignored) { return fallback + " (" + status + ")"; }
        }
    }
}
