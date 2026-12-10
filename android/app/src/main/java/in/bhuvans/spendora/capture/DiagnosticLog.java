package in.bhuvans.spendora.capture;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import java.text.DateFormat;
import java.util.Date;

/** Fixed messages only: never record SMS text, sender, amounts, tokens, or server bodies. */
final class DiagnosticLog {
    private static final String PREFS = "capture_diagnostics";
    private static final int LIMIT = 50;
    static synchronized void record(Context c, String message) {
        SharedPreferences prefs = c.getApplicationContext().getSharedPreferences(PREFS, 0);
        try {
            JSONArray existing = new JSONArray(prefs.getString("events", "[]"));
            JSONArray entries = new JSONArray();
            entries.put(DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.MEDIUM).format(new Date()) + " · " + message);
            for (int i = 0; i < existing.length() && i < LIMIT - 1; i++) entries.put(existing.getString(i));
            prefs.edit().putString("events", entries.toString()).apply();
        } catch (Exception ignored) { prefs.edit().remove("events").apply(); }
    }
    static synchronized String recent(Context c) {
        try {
            JSONArray entries = new JSONArray(c.getApplicationContext().getSharedPreferences(PREFS, 0).getString("events", "[]"));
            if (entries.length() == 0) return "No activity yet. New messages will appear here after SMS permission is granted.";
            StringBuilder result = new StringBuilder();
            for (int i = 0; i < entries.length(); i++) { if (i > 0) result.append("\n\n"); result.append(entries.getString(i)); }
            return result.toString();
        } catch (Exception e) { return "Activity log is unavailable."; }
    }
    static synchronized void clear(Context c) { c.getApplicationContext().getSharedPreferences(PREFS, 0).edit().remove("events").apply(); }
}
