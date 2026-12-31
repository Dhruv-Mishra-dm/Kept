package app.kept.planner;

import androidx.sqlite.SQLiteConnection;
import androidx.sqlite.SQLiteStatement;
import androidx.sqlite.driver.bundled.BundledSQLiteDriver;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Runs one SQL statement on the app's own database file, with rows by position. It brings its own SQLite,
 * because the one in older Android versions is too old for this app.
 * Capacitor calls plugins one at a time on a single thread, so one connection is enough.
 */
@CapacitorPlugin(name = "Sqlite")
public class Sqlite extends Plugin {

    private SQLiteConnection db;

    private SQLiteConnection open() {
        if (db == null) {
            File file = getContext().getDatabasePath("kept.db");
            file.getParentFile().mkdirs();
            db = new BundledSQLiteDriver().open(file.getPath());
        }
        return db;
    }

    @PluginMethod
    public void run(PluginCall call) {
        try (SQLiteStatement statement = open().prepare(call.getString("sql"))) {
            JSONArray params = call.getArray("params", new JSArray());
            for (int i = 0; i < params.length(); i++) bind(statement, i + 1, params.get(i));
            JSONArray rows = new JSONArray();
            while (statement.step()) {
                JSONArray row = new JSONArray();
                for (int i = 0; i < statement.getColumnCount(); i++) row.put(read(statement, i));
                rows.put(row);
            }
            JSObject result = new JSObject();
            result.put("rows", rows);
            call.resolve(result);
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    private static void bind(SQLiteStatement s, int at, Object value) {
        if (value == JSONObject.NULL) s.bindNull(at);
        else if (value instanceof Boolean) s.bindLong(at, (Boolean) value ? 1 : 0);
        else if (value instanceof Integer || value instanceof Long) s.bindLong(at, ((Number) value).longValue());
        else if (value instanceof Number) s.bindDouble(at, ((Number) value).doubleValue());
        else s.bindText(at, value.toString());
    }

    private static Object read(SQLiteStatement s, int at) throws Exception {
        switch (s.getColumnType(at)) {
            case 1: return s.getLong(at);
            case 2: return s.getDouble(at);
            case 5: return JSONObject.NULL;
            default: return s.getText(at);
        }
    }
}
