package app.kept.planner;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import android.util.Log;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Scanner;
import java.util.concurrent.TimeUnit;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * About every 15 minutes, on Wi-Fi: asks the computer for its reminders. So a task that was added there also rings
 * here, even if this app has not been opened since. Android decides the exact moment.
 */
public class Fetch extends JobService {

    private static final int JOB = 1;
    private static final int BASE64 = Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP;

    static void follow(Context c, String key, String urls) {
        prefs(c).edit().putString("key", key).putString("urls", urls).apply();
        JobScheduler jobs = c.getSystemService(JobScheduler.class);
        if (jobs.getPendingJob(JOB) != null) return; // setting it again would start the 15 minutes anew
        jobs.schedule(
            new JobInfo.Builder(JOB, new ComponentName(c, Fetch.class))
                .setPeriodic(TimeUnit.MINUTES.toMillis(15))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED)
                .setPersisted(true)
                .build()
        );
    }

    static void unfollow(Context c) {
        c.getSystemService(JobScheduler.class).cancel(JOB);
        prefs(c).edit().clear().apply();
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            try {
                fetch();
            } catch (GeneralSecurityException | JSONException | RuntimeException e) {
                Log.w("Kept", "Could not read the computer's reminders", e);
            }
            jobFinished(params, false); // the next turn comes anyway
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return false;
    }

    private void fetch() throws GeneralSecurityException, JSONException {
        String key = prefs(this).getString("key", null);
        if (key == null) return;
        JSONArray urls = new JSONArray(prefs(this).getString("urls", "[]"));
        String question = seal(key, "{\"ask\":\"reminders\"}");
        for (int i = 0; i < urls.length(); i++) {
            String answer;
            try {
                answer = post(urls.getString(i) + "/sync", question);
            } catch (IOException e) {
                continue; // not at home, or the computer is off
            }
            Alarms.fromComputer(this, new JSONObject(open(key, question.substring(0, 16), answer)).getJSONArray("reminders"));
            return;
        }
    }

    private static String post(String url, String body) throws IOException {
        HttpURLConnection http = (HttpURLConnection) new URL(url).openConnection();
        try {
            http.setConnectTimeout(5000);
            http.setReadTimeout(20000);
            http.setDoOutput(true);
            http.setRequestProperty("Content-Type", "text/plain");
            http.getOutputStream().write(body.getBytes(StandardCharsets.US_ASCII));
            if (http.getResponseCode() != 200) throw new IOException("Status " + http.getResponseCode());
            try (Scanner all = new Scanner(http.getInputStream(), "US-ASCII").useDelimiter("\\A")) {
                return all.hasNext() ? all.next() : "";
            }
        } finally {
            http.disconnect();
        }
    }

    // The same lock as src/lib/seal.ts: 12 random bytes, then the text locked with AES-256-GCM.

    private static String seal(String key, String text) throws GeneralSecurityException {
        byte[] nonce = new byte[12];
        new SecureRandom().nextBytes(nonce);
        byte[] locked = cipher(Cipher.ENCRYPT_MODE, key, nonce, "question").doFinal(text.getBytes(StandardCharsets.UTF_8));
        byte[] all = Arrays.copyOf(nonce, nonce.length + locked.length);
        System.arraycopy(locked, 0, all, nonce.length, locked.length);
        return Base64.encodeToString(all, BASE64);
    }

    private static String open(String key, String about, String sealed) throws GeneralSecurityException {
        byte[] all = Base64.decode(sealed, BASE64);
        byte[] text = cipher(Cipher.DECRYPT_MODE, key, Arrays.copyOf(all, 12), about).doFinal(all, 12, all.length - 12);
        return new String(text, StandardCharsets.UTF_8);
    }

    private static Cipher cipher(int mode, String key, byte[] nonce, String about) throws GeneralSecurityException {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(mode, new SecretKeySpec(Base64.decode(key, BASE64), "AES"), new GCMParameterSpec(128, nonce));
        cipher.updateAAD(about.getBytes(StandardCharsets.UTF_8));
        return cipher;
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("computer", Context.MODE_PRIVATE);
    }
}
