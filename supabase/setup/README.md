# SIMRA - Preparacion de entornos de prueba

## Objetivo

Documentar los archivos utilizados para preparar
un entorno independiente de pruebas de SIMRA.

Los scripts de esta carpeta no forman parte del
flujo ordinario de migraciones institucionales.

## Fuente oficial de la base de datos

El directorio supabase/migrations contiene las
migraciones oficiales de SIMRA.

Las migraciones deben conservar su numeracion
consecutiva y su orden de aplicacion.

Una migracion aplicada no debe modificarse
retroactivamente para incorporar nuevas funcionalidades.

Los cambios posteriores deben realizarse mediante
nuevas migraciones.

## Archivos de preparacion

| Archivo                         | Finalidad                                          |
| ------------------------------- | -------------------------------------------------- |
| generar_setup_test.ps1          | Generar el SQL consolidado                         |
| simra_test_setup.sql            | Archivo SQL generado localmente                    |
| 002_datos_ficticios_test.sql    | Crear datos academicos ficticios                   |
| 003_trabajos_ficticios_test.sql | Crear contratos, asignaciones y trabajos ficticios |

## Generacion del SQL consolidado

Desde la raiz del proyecto:

    .\supabase\setup\generar_setup_test.ps1

Para generar y copiar el SQL al portapapeles:

    .\supabase\setup\generar_setup_test.ps1 -CopiarPortapapeles

El generador:

- Identifica las migraciones SQL existentes.
- Ordena los archivos por nombre.
- Valida la numeracion consecutiva.
- Rechaza archivos vacios.
- Conserva el contenido de cada migracion.
- Genera un archivo UTF-8 sin BOM.
- Calcula el hash SHA-256 del archivo generado.

El generador no se conecta a Supabase y no
ejecuta instrucciones SQL.

## Archivo generado

El archivo simra_test_setup.sql se genera a partir
de las migraciones oficiales.

No debe editarse manualmente.

No debe almacenarse en Git porque puede regenerarse
a partir de las migraciones existentes.

## Preparacion de un entorno TEST nuevo

1. Crear un proyecto Supabase independiente.
2. Verificar que el esquema de SIMRA no exista.
3. Generar el SQL consolidado.
4. Revisar las migraciones que se aplicaran.
5. Ejecutar las migraciones en orden.
6. Verificar tablas, funciones, triggers y permisos.
7. Crear los datos academicos ficticios.
8. Configurar las credenciales locales de TEST.
9. Iniciar SIMRA con npm run dev:test.

Si el SQL consolidado no puede ejecutarse en un
solo bloque, aplicar las migraciones por separado
o en grupos consecutivos controlados.

El archivo consolidado no garantiza una unica
transaccion para todas las migraciones.

Si una migracion falla, comprobar cuales fueron
aplicadas antes de continuar.

## Datos ficticios iniciales

El archivo 002_datos_ficticios_test.sql fue creado
para el estado de la base de datos correspondiente
a las migraciones 001 a 026.

Incluye:

- Dos semestres ficticios.
- Dos facultades.
- Cuatro escuelas.
- Tres docentes.
- Doce cursos.
- Doce registros de cursos por semestre.
- Tarifarios independientes por semestre.

Los datos deben crearse exclusivamente en
un proyecto destinado a pruebas.

## Trabajos realizados ficticios

El archivo 003_trabajos_ficticios_test.sql requiere
que se hayan ejecutado previamente las pruebas de
guardado individual y configuracion masiva.

No debe ejecutarse inmediatamente despues del
archivo 002_datos_ficticios_test.sql.

Estado previo requerido:

- Seis cursos configurados.
- Dieciocho componentes economicos.
- Costo real de S/ 13,220.00.
- Sin contratos docentes.
- Sin asignaciones.
- Sin trabajos realizados.
- Sin remuneraciones.
- Sin desembolsos.

El script registra tres contratos docentes,
tres asignaciones y tres trabajos realizados.

## Pruebas de integracion

Consultar la documentacion ubicada en:

    tests/integracion/costos-economicos/README.md

Las paginas temporales archivadas contienen los
escenarios de integracion utilizados durante
la etapa 16.5.8 de SIMRA.

## Estado final de referencia

Despues de completar todas las pruebas:

- Cursos ficticios: 12
- Cursos configurados: 6
- Componentes economicos: 18
- Componentes protegidos: 3
- Trabajos realizados: 3
- Costo real: S/ 14,160.00
- Remuneraciones: 0
- Desembolsos: 0

## Seguridad

Los scripts de datos ficticios nunca deben
ejecutarse en SIMRA institucional.

No incluir en Git archivos de entorno,
credenciales ni claves secretas.

Los entornos deben utilizar proyectos Supabase
independientes.

La incorporacion de nuevas migraciones puede
requerir actualizar los scripts de datos ficticios
y las pruebas de integracion existentes.
