# PlayNC Open API Key 안전 등록 스크립트 (Windows DPAPI CurrentUser 암호화)
# 입력 시 화면 및 PowerShell 기록에 평문이 남지 않습니다.

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security

$sec = Read-Host 'PlayNC Open API Key 입력 (화면에 표시되지 않음)' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
try {
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr).Trim()
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

if ([string]::IsNullOrWhiteSpace($plain)) {
    Write-Error 'API 키가 비어 있습니다.'
    exit 1
}

$root = Split-Path -Parent $PSScriptRoot
$outPath = Join-Path $root '.plaync.key.dpapi'
$bytes = [System.Text.Encoding]::UTF8.GetBytes($plain)
$enc = [System.Security.Cryptography.ProtectedData]::Protect(
    $bytes,
    $null,
    [System.Security.Cryptography.DataProtectionScope]::CurrentUser
)
[Array]::Clear($bytes, 0, $bytes.Length)
[System.IO.File]::WriteAllText($outPath, [Convert]::ToBase64String($enc))

Write-Host '암호화 저장 완료:' $outPath
