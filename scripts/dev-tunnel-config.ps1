function Get-OikioDevTunnelOrigin {
    param([Parameter(Mandatory = $true)][string]$Value)
    $parsed = $null
    if (![Uri]::TryCreate($Value, [UriKind]::Absolute, [ref]$parsed) -or
        $parsed.Scheme -ne 'https' -or
        !$parsed.Host.EndsWith('.devtunnels.ms', [StringComparison]::OrdinalIgnoreCase) -or
        $parsed.UserInfo -or $parsed.Query -or $parsed.Fragment -or $parsed.AbsolutePath -ne '/') {
        throw 'Enter the HTTPS origin of your Dev Tunnel, without a path, query or login credentials.'
    }
    return $parsed.GetLeftPart([UriPartial]::Authority)
}
