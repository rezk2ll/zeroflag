# the strings of whisper64.exe as targets/whisper_gen.py encrypts them (copied by hand from there; the proof compares)
STRINGS = [
    'Whisper 64 - Blinksoft secure notes',            # 0  banner, printed in a loop
    'build 4.2.117 (retail)',                         # 1
    '------------------------------------',           # 2
    'Password: ',                                     # 3
    'Wrong password.',                                # 4
    'Access granted. Opening the vault...',           # 5
    'tuesday-is-patch-day',                           # 6  the password
    '--crew-diag',                                    # 7  the hidden switch
    'diagnostics mode',                               # 8
    'licence server: lic.blinksoft.example/v2/activate',   # 9
    'update channel: beta-ring-3',                    # 10
    'registry: HKCU\\Software\\Blinksoft\\Whisper',   # 11
    'key file: %APPDATA%\\Blinksoft\\whisper.key',    # 12
    'vault: 3 notes',                                 # 13
    'note 1: the master key is under the plant',      # 14
    'note 2: call patchwork about the dongle',        # 15
    'note 3: never ship the debug build',             # 16
    'This build has expired. Contact sales.',         # 17 only after 2031
    'debugger found, bye',                            # 18 only under a debugger
    'usage: whisper64.exe [options]',                 # 19 only with a wrong option
    'BLINK-INTERNAL-7731',                            # 20 never used by any code path that runs
    'support@blinksoft.example',                      # 21 same
]
