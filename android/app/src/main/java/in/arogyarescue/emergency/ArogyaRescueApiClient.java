package in.arogyarescue.emergency;

import android.os.Handler;
import android.os.Looper;

import com.google.gson.Gson;
import com.google.gson.JsonObject;

import java.io.IOException;
import java.util.concurrent.TimeUnit;

import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;

public class ArogyaRescueApiClient {

    public interface ApiCallback<T> {
        void onSuccess(T result);
        void onError(String errorMessage);
    }

    private static final MediaType JSON = MediaType.parse("application/json; charset=utf-8");
    private final String baseUrl;
    private final OkHttpClient client;
    private final Gson gson;
    private final Handler mainHandler;

    public ArogyaRescueApiClient(String baseUrl) {
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.client = new OkHttpClient.Builder()
                .connectTimeout(10, TimeUnit.SECONDS)
                .readTimeout(10, TimeUnit.SECONDS)
                .writeTimeout(10, TimeUnit.SECONDS)
                .build();
        this.gson = new Gson();
        this.mainHandler = new Handler(Looper.getMainLooper());
    }

    // 1. Fetch State
    public void getState(ApiCallback<JsonObject> callback) {
        Request request = new Request.Builder()
                .url(baseUrl + "/api/state")
                .get()
                .build();

        executeAsync(request, callback);
    }

    // 2. Update Live GPS Location
    public void updateLocation(double lat, double lng, String address, String city, String state, ApiCallback<JsonObject> callback) {
        JsonObject payload = new JsonObject();
        payload.addProperty("lat", lat);
        payload.addProperty("lng", lng);
        payload.addProperty("address", address);
        payload.addProperty("city", city);
        payload.addProperty("state", state);

        Request request = new Request.Builder()
                .url(baseUrl + "/api/location/update")
                .post(RequestBody.create(payload.toString(), JSON))
                .build();

        executeAsync(request, callback);
    }

    // 3. Trigger 1-Tap Emergency SOS
    public void triggerSos(double lat, double lng, String address, String source, String severity, ApiCallback<JsonObject> callback) {
        JsonObject payload = new JsonObject();
        payload.addProperty("lat", lat);
        payload.addProperty("lng", lng);
        payload.addProperty("address", address);
        payload.addProperty("source", source);
        payload.addProperty("severity", severity);

        Request request = new Request.Builder()
                .url(baseUrl + "/api/sos/trigger")
                .post(RequestBody.create(payload.toString(), JSON))
                .build();

        executeAsync(request, callback);
    }

    // 4. Cancel Active SOS
    public void cancelSos(ApiCallback<JsonObject> callback) {
        Request request = new Request.Builder()
                .url(baseUrl + "/api/sos/cancel")
                .post(RequestBody.create("{}", JSON))
                .build();

        executeAsync(request, callback);
    }

    // 5. Update Rescue Stage (Paramedic)
    public void updateRescueStage(int stage, ApiCallback<JsonObject> callback) {
        JsonObject payload = new JsonObject();
        payload.addProperty("stage", stage);

        Request request = new Request.Builder()
                .url(baseUrl + "/api/sos/update-stage")
                .post(RequestBody.create(payload.toString(), JSON))
                .build();

        executeAsync(request, callback);
    }

    // 6. AI Medical Voice Triage
    public void queryAiTriage(String query, ApiCallback<JsonObject> callback) {
        JsonObject payload = new JsonObject();
        payload.addProperty("query", query);

        Request request = new Request.Builder()
                .url(baseUrl + "/api/ai/triage")
                .post(RequestBody.create(payload.toString(), JSON))
                .build();

        executeAsync(request, callback);
    }

    // 7. Dispatch Crowdsourced Volunteers
    public void dispatchVolunteers(ApiCallback<JsonObject> callback) {
        Request request = new Request.Builder()
                .url(baseUrl + "/api/volunteers/dispatch")
                .post(RequestBody.create("{}", JSON))
                .build();

        executeAsync(request, callback);
    }

    private void executeAsync(Request request, ApiCallback<JsonObject> callback) {
        client.newCall(request).enqueue(new Callback() {
            @Override
            public void onFailure(Call call, IOException e) {
                mainHandler.post(() -> callback.onError(e.getMessage()));
            }

            @Override
            public void onResponse(Call call, Response response) throws IOException {
                if (response.isSuccessful() && response.body() != null) {
                    String bodyStr = response.body().string();
                    JsonObject json = gson.fromJson(bodyStr, JsonObject.class);
                    mainHandler.post(() -> callback.onSuccess(json));
                } else {
                    mainHandler.post(() -> callback.onError("HTTP " + response.code()));
                }
            }
        });
    }
}
