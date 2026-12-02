
# ======================================================
# SIMRA - GENERADOR DE MIGRACIONES CONSOLIDADAS
# Uso exclusivo para preparar entornos de prueba.
# No ejecuta SQL ni establece conexiones a Supabase.
# ======================================================

[CmdletBinding()]
param(
    [switch]$CopiarPortapapeles
)

$ErrorActionPreference = "Stop"

# ======================================================
# 1. RESOLVER RUTAS DEL PROYECTO
# ======================================================

$rutaSupabase = Split-Path -Parent $PSScriptRoot

$rutaMigraciones = Join-Path `
    $rutaSupabase "migrations"

$rutaSalida = Join-Path `
    $PSScriptRoot "simra_test_setup.sql"

if (-not (
    Test-Path -LiteralPath $rutaMigraciones `
        -PathType Container
)) {
    throw "No se encontro el directorio de migraciones."
}

# ======================================================
# 2. OBTENER MIGRACIONES
# ======================================================

$archivos = @(
    Get-ChildItem `
        -LiteralPath $rutaMigraciones `
        -Filter "*.sql" `
        -File |
    Sort-Object Name
)

if ($archivos.Count -eq 0) {
    throw "No se encontraron migraciones SQL."
}

# ======================================================
# 3. VALIDAR NUMERACION DE MIGRACIONES
# ======================================================

$numeroEsperado = 1

foreach ($archivo in $archivos) {

    if ($archivo.Name -notmatch '^(\d{3})_.+\.sql$') {

        throw "Nombre de migracion invalido: $($archivo.Name)"

    }

    $numeroActual = [int]$Matches[1]

    if ($numeroActual -ne $numeroEsperado) {

        throw (
            "Secuencia de migraciones incorrecta. " +
            "Esperado: $numeroEsperado. " +
            "Encontrado: $numeroActual."
        )

    }

    $numeroEsperado++

}

# ======================================================
# 4. PREPARAR DOCUMENTO SQL CONSOLIDADO
# ======================================================

$contenido = New-Object System.Text.StringBuilder

[void]$contenido.AppendLine(
    "-- ====================================================="
)

[void]$contenido.AppendLine(
    "-- SIMRA - MIGRACIONES CONSOLIDADAS"
)

[void]$contenido.AppendLine(
    "-- ARCHIVO GENERADO AUTOMATICAMENTE"
)

[void]$contenido.AppendLine(
    "-- NO MODIFICAR MANUALMENTE"
)

[void]$contenido.AppendLine(
    "-- EJECUTAR SOLO EN UN ENTORNO TEST NUEVO Y VACIO"
)

[void]$contenido.AppendLine(
    "-- NO EJECUTAR EN SIMRA INSTITUCIONAL"
)

[void]$contenido.AppendLine(
    "-- Total de migraciones: $($archivos.Count)"
)

[void]$contenido.AppendLine(
    "-- ====================================================="
)

[void]$contenido.AppendLine()

# ======================================================
# 5. CONSOLIDAR MIGRACIONES
# ======================================================

foreach ($archivo in $archivos) {

    $sql = [System.IO.File]::ReadAllText(
        $archivo.FullName,
        [System.Text.Encoding]::UTF8
    )

    if ([string]::IsNullOrWhiteSpace($sql)) {

        throw "Migracion vacia: $($archivo.Name)"

    }

    [void]$contenido.AppendLine(
        "-- ====================================================="
    )

    [void]$contenido.AppendLine(
        "-- INICIO: $($archivo.Name)"
    )

    [void]$contenido.AppendLine(
        "-- ====================================================="
    )

    [void]$contenido.AppendLine()

    [void]$contenido.AppendLine($sql)

    [void]$contenido.AppendLine()

    [void]$contenido.AppendLine(
        "-- FIN: $($archivo.Name)"
    )

    [void]$contenido.AppendLine()

    Write-Host "Incluida: $($archivo.Name)" `
        -ForegroundColor Green

}

# ======================================================
# 6. GUARDAR ARCHIVO UTF-8 SIN BOM
# ======================================================

$utf8SinBom = New-Object `
    System.Text.UTF8Encoding($false)

[System.IO.File]::WriteAllText(
    $rutaSalida,
    $contenido.ToString(),
    $utf8SinBom
)

# ======================================================
# 7. VERIFICAR ARCHIVO GENERADO
# ======================================================

$archivoGenerado = Get-Item `
    -LiteralPath $rutaSalida

$hashGenerado = Get-FileHash `
    -LiteralPath $rutaSalida `
    -Algorithm SHA256

# ======================================================
# 8. COPIAR AL PORTAPAPELES (OPCIONAL)
# ======================================================

if ($CopiarPortapapeles) {

    $contenido.ToString() | Set-Clipboard

    Write-Host "SQL copiado al portapapeles." `
        -ForegroundColor Green

}

# ======================================================
# 9. RESULTADOS
# ======================================================

Write-Host "`n=============================================" `
    -ForegroundColor Cyan

Write-Host "SIMRA - SQL CONSOLIDADO GENERADO" `
    -ForegroundColor Cyan

Write-Host "Migraciones incluidas: $($archivos.Count)"

Write-Host "Archivo: $($archivoGenerado.Name)"

Write-Host "Tamano: $($archivoGenerado.Length) bytes"

Write-Host "SHA256: $($hashGenerado.Hash)"

Write-Host "No se realizaron operaciones en Supabase."

Write-Host "=============================================" `
    -ForegroundColor Cyan
