package io.github.phrixn.ontos;

import android.app.Activity;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Bundle;

/** Shows Android's own "start recording?" question, then hands the answer to the recorder. */
public class RecordActivity extends Activity {
  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    Core.init(this);
    if (saved == null) {
      MediaProjectionManager screens = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
      startActivityForResult(screens.createScreenCaptureIntent(), 1);
    }
  }
  @Override protected void onActivityResult(int request, int result, Intent data) {
    if (result == RESULT_OK && data != null) {
      Intent start = new Intent(this, RecordService.class).putExtra("code", result).putExtra("data", data);
      if (Build.VERSION.SDK_INT >= 26) startForegroundService(start);
    }
    finish();
  }
}
