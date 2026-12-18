/*
 * Copyright 2020 Google Inc.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package com.insightrpg.app;

import android.content.pm.ActivityInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

import androidx.browser.customtabs.CustomTabsClient;

import com.google.androidbrowserhelper.trusted.SessionStore;
import com.google.androidbrowserhelper.trusted.SharedPreferencesTokenStore;
import com.google.androidbrowserhelper.trusted.TwaLauncher;

import java.util.Arrays;
import java.util.List;

// The app from the Sklep Play: Bubblewrap's launcher (the generated project,
// android/twa-manifest.json), and two things of the game's own (#480,
// DECISIONS.md, "Aplikacja otwiera grę w Chrome").
public class LauncherActivity
        extends com.google.androidbrowserhelper.trusted.LauncherActivity {

    // Google Play's billing reaches the game's page only in Chrome (the
    // Digital Goods API), so the game opens in Chrome whenever the phone has
    // it, installed and turned on, whatever its default browser is. Without
    // Chrome it opens in the default browser, as the library chooses.
    private static final List<String> CHROME = Arrays.asList(
            "com.android.chrome", "com.chrome.beta", "com.chrome.dev", "com.chrome.canary");

    // The mark of this app's build on the game's address, for the shop's
    // notes where Google Play does not answer (src/client/play-billing.js).
    private static final String APP_MARK = "app";
    private static final String APP_BUILD = "2";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Setting an orientation crashes the app due to the transparent background on Android 8.0
        // Oreo and below. We only set the orientation on Oreo and above. This only affects the
        // splash screen and Chrome will still respect the orientation.
        // See https://github.com/GoogleChromeLabs/bubblewrap/issues/496 for details.
        if (Build.VERSION.SDK_INT > Build.VERSION_CODES.O) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_USER_PORTRAIT);
        } else {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        }
    }

    @Override
    protected TwaLauncher createTwaLauncher() {
        String chrome = CustomTabsClient.getPackageName(this, CHROME, true);
        if (chrome == null) {
            return super.createTwaLauncher();
        }
        return new TwaLauncher(this, chrome, SessionStore.makeSessionId(getTaskId()),
                new SharedPreferencesTokenStore(this));
    }

    @Override
    protected Uri getLaunchingUrl() {
        Uri uri = super.getLaunchingUrl();
        if (uri == null || uri.getQueryParameter(APP_MARK) != null) {
            return uri;
        }
        return uri.buildUpon().appendQueryParameter(APP_MARK, APP_BUILD).build();
    }
}
