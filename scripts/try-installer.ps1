# The Windows side of try-installer.js.
#   game  a borderless full-screen green window that stays up, in place of a game; prints its handle
#   look  a screenshot into -Out, and as JSON: how much of the screen has each colour of the check, and
#         how Windows sees the overlay window -Overlay (above others, click-through, never activated)
param([Parameter(Mandatory)][ValidateSet('game', 'look')][string]$Do, [string]$Out, [long]$Overlay)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing

if ($Do -eq 'game') {
	$form = New-Object System.Windows.Forms.Form
	$form.FormBorderStyle = 'None'
	$form.WindowState = 'Maximized'
	$form.BackColor = [System.Drawing.Color]::FromArgb(0, 128, 0)
	$form.Text = 'try-installer game'
	$form.Add_Shown({ $form.Activate(); [Console]::Out.WriteLine("handle $($form.Handle.ToInt64())"); [Console]::Out.Flush() })
	[System.Windows.Forms.Application]::Run($form)
	return
}

Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Runtime.InteropServices;
public static class Look {
	[DllImport("user32.dll")] static extern int GetWindowLong(IntPtr window, int index);
	[DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
	[DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point point);
	[DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window, uint flags);
	public static int Style(long window) { return GetWindowLong(new IntPtr(window), -20); }
	public static long Foreground() { return GetForegroundWindow().ToInt64(); }
	public static long At(int x, int y) { return GetAncestor(WindowFromPoint(new Point(x, y)), 2).ToInt64(); }
	public static int Count(Bitmap image, int red, int green, int blue) {
		int found = 0;
		for (int y = 0; y < image.Height; y++) for (int x = 0; x < image.Width; x++) {
			Color c = image.GetPixel(x, y);
			if (Math.Abs(c.R - red) < 6 && Math.Abs(c.G - green) < 6 && Math.Abs(c.B - blue) < 6) found++;
		}
		return found;
	}
}
'@
$screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$image = New-Object System.Drawing.Bitmap $screen.Width, $screen.Height
$graphics = [System.Drawing.Graphics]::FromImage($image)
$graphics.CopyFromScreen($screen.Location, [System.Drawing.Point]::Empty, $screen.Size)
$image.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$style = [Look]::Style($Overlay)
@{
	width = $screen.Width; height = $screen.Height
	game = [Look]::Count($image, 0, 128, 0)
	page = [Look]::Count($image, 255, 0, 255)
	card = [Look]::Count($image, 14, 14, 16)
	cardEdge = [Look]::Count($image, 236, 92, 50)
	topmost = [bool]($style -band 0x8)
	clickThrough = [bool]($style -band 0x20)
	noActivate = [bool]($style -band 0x08000000)
	foreground = [Look]::Foreground()
	underCard = [Look]::At([int]($screen.Width / 2), [int]($screen.Height * 0.12 + 40))
} | ConvertTo-Json -Compress
