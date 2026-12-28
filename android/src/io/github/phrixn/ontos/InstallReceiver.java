package io.github.phrixn.ontos;

import android.content.*;
import android.content.pm.PackageInstaller;

/** Android asks the person to confirm every install: show that question. */
public class InstallReceiver extends BroadcastReceiver {
  @SuppressWarnings("deprecation")
  @Override public void onReceive(Context context, Intent intent) {
    Core.init(context);
    int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
    if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
      Intent ask = intent.getParcelableExtra(Intent.EXTRA_INTENT);
      if (ask != null) Core.open(ask);
    } else if (status != PackageInstaller.STATUS_SUCCESS) Core.set("updateStatus", "The update was not installed.");
  }
}
