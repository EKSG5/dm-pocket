param(
  [string]$Source = "icons/dm-pocket-icon.png.png"
)

Add-Type -AssemblyName System.Drawing

$projectRoot = Split-Path -Parent $PSScriptRoot
$sourcePath = Join-Path $projectRoot $Source
$iconsPath = Join-Path $projectRoot "icons"
$canonicalSource = Join-Path $iconsPath "dm-pocket-icon.png"

if (-not (Test-Path -LiteralPath $sourcePath)) {
  throw "Source icon not found: $sourcePath"
}

Copy-Item -LiteralPath $sourcePath -Destination $canonicalSource -Force

function Save-ResizedIcon {
  param([System.Drawing.Image]$Image, [int]$Size, [string]$OutputPath)

  $bitmap = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bitmap.SetResolution(96, 96)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  try {
    $graphics.Clear([System.Drawing.Color]::White)
    $graphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
    $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graphics.DrawImage($Image, 0, 0, $Size, $Size)
    $bitmap.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Png)
  } finally {
    $graphics.Dispose()
    $bitmap.Dispose()
  }
}

$sourceImage = [System.Drawing.Image]::FromFile($sourcePath)
try {
  Save-ResizedIcon $sourceImage 192 (Join-Path $iconsPath "icon-192.png")
  Save-ResizedIcon $sourceImage 512 (Join-Path $iconsPath "icon-512.png")

  $maskableSize = 512
  $contentSize = 410
  $contentOffset = [int](($maskableSize - $contentSize) / 2)
  $blue = ([System.Drawing.Bitmap]$sourceImage).GetPixel([int]($sourceImage.Width * 0.1), [int]($sourceImage.Height * 0.5))
  $maskable = New-Object System.Drawing.Bitmap($maskableSize, $maskableSize, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $maskable.SetResolution(96, 96)
  $graphics = [System.Drawing.Graphics]::FromImage($maskable)
  try {
    $graphics.Clear($blue)
    $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $radius = 76
    $diameter = $radius * 2
    $clipPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    try {
      $clipPath.AddArc($contentOffset, $contentOffset, $diameter, $diameter, 180, 90)
      $clipPath.AddArc($contentOffset + $contentSize - $diameter, $contentOffset, $diameter, $diameter, 270, 90)
      $clipPath.AddArc($contentOffset + $contentSize - $diameter, $contentOffset + $contentSize - $diameter, $diameter, $diameter, 0, 90)
      $clipPath.AddArc($contentOffset, $contentOffset + $contentSize - $diameter, $diameter, $diameter, 90, 90)
      $clipPath.CloseFigure()
      $graphics.SetClip($clipPath)
      $graphics.DrawImage($sourceImage, $contentOffset, $contentOffset, $contentSize, $contentSize)
      $graphics.ResetClip()
    } finally {
      $clipPath.Dispose()
    }
    $maskable.Save((Join-Path $iconsPath "icon-maskable-512.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  } finally {
    $graphics.Dispose()
    $maskable.Dispose()
  }
} finally {
  $sourceImage.Dispose()
}

Write-Output "Generated DM Pocket icons."
