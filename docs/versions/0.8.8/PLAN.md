# 0.8.8-dev.1 · Windows stability

[QA](QA.md) · [Parity](PARITY.md)

Handle failed WebView2 loads without assuming sign-out, wait for profile cleanup on disconnect and repair an existing ReadyCheck startup path on manual launch after relocation.

Reuse the separate 0.8.7 WebView2 profiles. Verify Muse and Tripo on restart, relocation, sign-in launch and independent disconnect. Preserve absent and unrelated startup entries. Recheck RC19 without changing taskbar layout or adding providers. Mac changes only its development version.
