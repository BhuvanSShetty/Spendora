package in.bhuvans.spendora.capture;

import android.content.Context;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Comparator;

final class CaptureQueue {
    private static File dir(Context c) { File dir = new File(c.getFilesDir(), "capture_queue"); if (!dir.exists()) dir.mkdirs(); return dir; }
    static synchronized void enqueue(Context c, JSONObject event, String owner) throws Exception {
        JSONObject record = new JSONObject().put("owner", owner).put("event", event);
        byte[] encrypted = new SecureStore(c).seal(record.toString()).getBytes(StandardCharsets.US_ASCII);
        String id = event.getString("client_event_id");
        File temp = new File(dir(c), id + ".tmp"), target = new File(dir(c), id + ".capture");
        try (FileOutputStream out = new FileOutputStream(temp)) { out.write(encrypted); out.getFD().sync(); }
        if (!temp.renameTo(target)) throw new IllegalStateException("Unable to save capture");
    }
    static synchronized File[] pending(Context c) {
        File[] files = dir(c).listFiles((d, name) -> name.endsWith(".capture"));
        if (files == null) return new File[0];
        Arrays.sort(files, Comparator.comparing(File::getName)); return files;
    }
    static boolean hasPending(Context c) { return pending(c).length > 0; }
    static JSONObject read(Context c, File f) throws Exception {
        String value = new String(Files.readAllBytes(f.toPath()), StandardCharsets.US_ASCII);
        return new JSONObject(new SecureStore(c).open(value));
    }
    static synchronized void clear(Context c) { for (File f : pending(c)) f.delete(); }
}
