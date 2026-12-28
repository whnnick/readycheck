# ReadyCheck 0.8.4

Windows waits for Muse to load before asking for sign-in. Mac uses a stable signed credential service to reduce repeated prompts after updates.

- Windows flushes the existing Muse partition after a successful read and retries failed navigation on refresh. Disconnect clears the session. Expired and session-only logins may require signing in again.
- Mac keeps the same Codex and DeepSeek Keychain items. On the first upgrade, retry each item under Settings → Connections if prompted. Confirm that the request comes from ReadyCheck’s CredentialService before choosing Always Allow. Keep existing credentials.
- Upgrade and restart tests use isolated synthetic data. Live Windows reboot with a Muse account and personal Keychain approval remain manual checks.

Apple silicon, macOS 14 or later, locally signed without Apple notarization. Extract the entire unsigned Windows x64 ZIP before launch.

[QA](QA.md) · [Mac + Windows](PARITY.md)
