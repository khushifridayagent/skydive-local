#requires -Version 5.1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$form = New-Object System.Windows.Forms.Form
$form.Text = 'Skydive synthetic accessibility fixture'
$form.Width = 480
$form.Height = 180
$box = New-Object System.Windows.Forms.TextBox
$box.Name = 'synthetic-note'
$box.AccessibleName = 'Skydive synthetic note'
$box.AccessibleRole = [System.Windows.Forms.AccessibleRole]::Text
$box.Text = 'Synthetic note: verify the handoff.'
$box.ReadOnly = $true
$box.Dock = [System.Windows.Forms.DockStyle]::Top
$panel = New-Object System.Windows.Forms.Panel
$panel.Dock = [System.Windows.Forms.DockStyle]::Fill
$panel.Controls.Add($box)
$form.Controls.Add($panel)
$form.Add_Shown({
    [Console]::WriteLine($form.Handle.ToInt64())
    [Console]::Out.Flush()
})
try { [System.Windows.Forms.Application]::Run($form) } finally { $form.Dispose() }
