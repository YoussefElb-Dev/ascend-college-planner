$ErrorActionPreference = 'Stop'

Write-Host 'Ascend Cloudflare Workers Secret Setup' -ForegroundColor Cyan
Write-Host 'Secrets are sent directly from your machine to Cloudflare Workers via Wrangler.' -ForegroundColor DarkGray
Write-Host ''

$specs = @(
  @{ Name = 'ASCEND_GITHUB_TOKEN'; Prompt = 'ASCEND_GITHUB_TOKEN (fine-grained PAT for ascend-private-sync)' },
  @{ Name = 'ASCEND_SYNC_KEY'; Prompt = 'ASCEND_SYNC_KEY (32-byte base64 sync encryption key)' },
  @{ Name = 'ASCEND_SESSION_SECRET'; Prompt = 'ASCEND_SESSION_SECRET (32+ byte base64 secret, or press Enter to generate new)' },
  @{ Name = 'ASCEND_GITHUB_CLIENT_ID'; Prompt = 'ASCEND_GITHUB_CLIENT_ID (optional GitHub OAuth app client ID)' },
  @{ Name = 'ASCEND_GITHUB_CLIENT_SECRET'; Prompt = 'ASCEND_GITHUB_CLIENT_SECRET (optional GitHub OAuth app client secret)' }
)

foreach ($item in $specs) {
  $sec = Read-Host -Prompt $item.Prompt -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
  try {
    $val = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
  if ([string]::IsNullOrWhiteSpace($val)) {
    if ($item.Name -eq 'ASCEND_SESSION_SECRET') {
      $bytes = New-Object byte[] 48
      [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
      $val = [Convert]::ToBase64String($bytes)
      Write-Host 'Generated fresh 48-byte base64 ASCEND_SESSION_SECRET.' -ForegroundColor Yellow
    } else {
      Write-Host "Skipping $($item.Name) (blank)." -ForegroundColor DarkYellow
      continue
    }
  }
  $val | npx wrangler secret put $item.Name
  if ($LASTEXITCODE -ne 0) { throw "Failed setting $($item.Name)" }
}

Write-Host ''
Write-Host 'Configured Cloudflare Worker secrets:' -ForegroundColor Green
npx wrangler secret list
