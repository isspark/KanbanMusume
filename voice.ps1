$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$lines = Get-Content "$PSScriptRoot/src/lines.json" -Raw -Encoding UTF8 | ConvertFrom-Json
$dir = New-Item -ItemType Directory -Force "$PSScriptRoot/public/voice"
$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $speaker.SelectVoice('Microsoft Huihui Desktop')
  $speaker.Rate = -1
  foreach ($group in $lines.PSObject.Properties) {
    for ($i=0; $i -lt $group.Value.Count; $i++) {
      $speaker.SetOutputToWaveFile((Join-Path $dir.FullName "$($group.Name)$i.wav"))
      $speaker.Speak($group.Value[$i])
      $speaker.SetOutputToNull()
    }
  }
} finally { $speaker.Dispose() }
