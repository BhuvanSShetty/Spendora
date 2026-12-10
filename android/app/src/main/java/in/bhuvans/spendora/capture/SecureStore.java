package in.bhuvans.spendora.capture;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** The Android Keystore key is not exportable; app data is excluded from backup. */
final class SecureStore {
    static final Object SESSION_LOCK = new Object();
    private static final String ALIAS = "spendora_capture_v1";
    private final Context context;
    SecureStore(Context context) { this.context = context.getApplicationContext(); }
    private SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null);
        if (!ks.containsAlias(ALIAS)) {
            KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            gen.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
            gen.generateKey();
        }
        return ((KeyStore.SecretKeyEntry) ks.getEntry(ALIAS, null)).getSecretKey();
    }
    synchronized String seal(String text) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, key());
        byte[] iv = cipher.getIV(), encrypted = cipher.doFinal(text.getBytes(StandardCharsets.UTF_8));
        byte[] out = Arrays.copyOf(iv, iv.length + encrypted.length); System.arraycopy(encrypted, 0, out, iv.length, encrypted.length);
        return Base64.encodeToString(out, Base64.NO_WRAP);
    }
    synchronized String open(String value) throws Exception {
        byte[] data = Base64.decode(value, Base64.NO_WRAP);
        if (data.length < 29) throw new IllegalArgumentException("Invalid encrypted data");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Arrays.copyOfRange(data, 0, 12)));
        return new String(cipher.doFinal(Arrays.copyOfRange(data, 12, data.length)), StandardCharsets.UTF_8);
    }
    void saveConfig(String token, String senders) throws Exception {
        JSONObject config = new JSONObject().put("token", token).put("senders", senders);
        if (!context.getSharedPreferences("capture", 0).edit().putString("config", seal(config.toString())).commit()) throw new IllegalStateException("Could not save connection");
    }
    void saveAccount(String email, String token) throws Exception {
        JSONObject config = new JSONObject().put("email", email).put("token", token);
        if (!context.getSharedPreferences("capture", 0).edit().putString("config", seal(config.toString())).commit()) throw new IllegalStateException("Could not save connection");
    }
    JSONObject config() throws Exception {
        String value = context.getSharedPreferences("capture", 0).getString("config", "");
        return value.isEmpty() ? null : new JSONObject(open(value));
    }
    static String fingerprint(String token) throws Exception {
        return Base64.encodeToString(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
    }
}
