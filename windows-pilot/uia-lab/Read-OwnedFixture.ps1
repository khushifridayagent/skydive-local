# Read-only proof for the synthetic child fixture; not a desktop automation API.
function Read-OwnedFixture {
    param(
        [Parameter(Mandatory=$true)][System.Diagnostics.Process]$Child,
        [Parameter(Mandatory=$true)][IntPtr]$Handle
    )
    if ($Handle -eq [IntPtr]::Zero -or $Child.HasExited -or $Child.Id -eq $PID) {
        throw 'Fixture identity unavailable'
    }
    $expectedPid = $Child.Id
    $root = [System.Windows.Automation.AutomationElement]::FromHandle($Handle)
    if ($null -eq $root -or $root.Current.ProcessId -ne $expectedPid -or
        $root.Current.Name -cne 'Skydive synthetic accessibility fixture') {
        throw 'Unexpected fixture root'
    }
    $name = [System.Windows.Automation.PropertyCondition]::new(
        [System.Windows.Automation.AutomationElement]::NameProperty,
        'Skydive synthetic note')
    $edit = [System.Windows.Automation.PropertyCondition]::new(
        [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
        [System.Windows.Automation.ControlType]::Edit)
    $condition = [System.Windows.Automation.AndCondition]::new($name,$edit)
    $matches = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants,$condition)
    if ($matches.Count -ne 1) { throw 'Missing or ambiguous synthetic control' }
    $element = $matches.Item(0)
    if ($element.Current.ProcessId -ne $expectedPid -or
        $element.Current.IsPassword -or $Child.HasExited) {
        throw 'Unexpected synthetic control identity'
    }
    $pattern = [System.Windows.Automation.ValuePattern]$element.GetCurrentPattern(
        [System.Windows.Automation.ValuePattern]::Pattern)
    if (-not $pattern.Current.IsReadOnly) { throw 'Expected read-only fixture' }
    $observed = $pattern.Current.Value
    if ($Child.HasExited -or $root.Current.ProcessId -ne $expectedPid -or
        $element.Current.ProcessId -ne $expectedPid -or
        $observed -cne 'Synthetic note: verify the handoff.') {
        throw 'Fixture changed or returned unexpected content'
    }
    [pscustomobject]@{ ProcessId = $expectedPid; Text = $observed; ReadOnly = $true }
}
