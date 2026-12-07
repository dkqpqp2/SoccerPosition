package com.soccerpositionmanagement.app;

import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AlertDialog;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final String SITE_HOST = "www.soccerpositionmanagement.com";
    private static final String HOME_URL = "https://" + SITE_HOST + "/dashboard";

    private AlertDialog exitDialog;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 안드로이드 뒤로가기(버튼·제스처 공통):
        //  - 홈(대시보드)이면 "앱을 종료하시겠습니까?" 확인 창
        //  - 안쪽 화면이면 직전 화면으로
        //  - 돌아갈 화면이 없으면(알림으로 바로 열린 화면 등) 꺼지지 않고 홈으로
        // 웹 코드(JS)가 아닌 앱에서 처리하므로 카카오 로그인처럼 우리 웹이 안 돌아가는 화면에서도 똑같이 동작한다.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                onBackAction();
            }
        });
    }

    private void onBackAction() {
        WebView web = getBridge() != null ? getBridge().getWebView() : null;
        if (web == null) {
            finish();
            return;
        }
        if (isHome(web.getUrl())) {
            confirmExit();
        } else if (web.canGoBack()) {
            web.goBack();
        } else {
            web.loadUrl(HOME_URL);
        }
    }

    /** 우리 사이트의 홈(/dashboard) 또는 시작 화면(/)인지 */
    private boolean isHome(String url) {
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        if (!SITE_HOST.equals(uri.getHost())) return false;
        String path = uri.getPath();
        if (path == null || path.isEmpty()) return true;
        while (path.length() > 1 && path.endsWith("/")) path = path.substring(0, path.length() - 1);
        return path.equals("/") || path.equals("/dashboard");
    }

    private void confirmExit() {
        if (exitDialog != null && exitDialog.isShowing()) return;
        exitDialog = new AlertDialog.Builder(this, androidx.appcompat.R.style.Theme_AppCompat_Dialog_Alert)
            .setMessage("앱을 종료하시겠습니까?")
            .setNegativeButton("취소", null)
            .setPositiveButton("종료", (dialog, which) -> finish())
            .create();
        exitDialog.show();
    }

    @Override
    public void onDestroy() {
        if (exitDialog != null && exitDialog.isShowing()) exitDialog.dismiss();
        super.onDestroy();
    }
}
