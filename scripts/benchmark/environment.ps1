$ErrorActionPreference = 'Stop'
$OutputEncoding = [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
function Read-Cim($className, $fields) {
  try { return Get-CimInstance -ClassName $className | Select-Object -Property $fields }
  catch { return @{status='unavailable'; reason='Windows CIM read was not permitted or supported'} }
}
$power = 'unavailable'
try { $raw = powercfg /getactivescheme; if ($LASTEXITCODE -eq 0) { $power = ($raw -split '\(')[-1].TrimEnd(')') } } catch { }
$storage = @{status='unavailable';reason='Storage type not readable'}
try { $storage = Get-PhysicalDisk | Select-Object MediaType,BusType } catch { }
[ordered]@{
  capturedAt = (Get-Date).ToUniversalTime().ToString('o')
  os = Read-Cim 'Win32_OperatingSystem' @('Caption','Version','BuildNumber','TotalVisibleMemorySize','FreePhysicalMemory')
  cpu = Read-Cim 'Win32_Processor' @('Name','NumberOfCores','NumberOfLogicalProcessors')
  gpu = Read-Cim 'Win32_VideoController' @('Name','DriverVersion','CurrentHorizontalResolution','CurrentVerticalResolution','CurrentRefreshRate')
  powerPlan = $power
  storage = $storage
  apps = @(Get-Process node,msedge,obs64,TikFinity -ErrorAction SilentlyContinue | Group-Object ProcessName | Select-Object Name,Count)
} | ConvertTo-Json -Depth 5