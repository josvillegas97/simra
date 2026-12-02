# SIMRA - Pruebas de integracion de costos economicos

## Objetivo

Conservar los escenarios de pruebas de integracion
desarrollados durante la etapa 16.5.8 de SIMRA.

Estas pruebas permiten verificar los servicios de costos
economicos por curso, la configuracion masiva y las
protecciones historicas implementadas en Supabase.

## Tecnologias

- Astro
- TypeScript
- Tailwind CSS
- Supabase
- PostgreSQL

## Archivos archivados

| Archivo                                  | Finalidad                                     |
| ---------------------------------------- | --------------------------------------------- |
| costos-economicos.astro.bak              | Consultas e indicadores economicos            |
| previsualizacion-costos.astro.bak        | Previsualizacion economica                    |
| guardado-individual-costos.astro.bak     | Guardado individual inicial                   |
| modificacion-individual-costos.astro.bak | Modificacion de componentes                   |
| eliminacion-individual-costos.astro.bak  | Eliminacion de componentes                    |
| validacion-individual-costos.astro.bak   | Rechazo de operaciones individuales invalidas |
| configuracion-masiva-costos.astro.bak    | Previsualizacion y guardado masivo            |
| validacion-masiva-costos.astro.bak       | Rechazo de operaciones masivas invalidas      |
| proteccion-historica-costos.astro.bak    | Proteccion de componentes historicos          |

## Entornos

### SIMRA institucional

- Comando: npm run dev
- Puerto habitual: 4321
- Archivo de entorno: .env
- Contiene datos academicos institucionales.

### SIMRA-TEST

- Comando: npm run dev:test
- Puerto habitual: 4322
- Archivo de entorno: .env.test
- Contiene exclusivamente datos ficticios de pruebas.

Las pruebas que realizan escrituras deben ejecutarse
exclusivamente en SIMRA-TEST.

Nunca ejecutar operaciones ficticias de escritura
contra el proyecto institucional.

## Estado final de referencia

Al finalizar las pruebas de integracion de la etapa 16.5.8:

- Migraciones SQL: 26
- Semestres ficticios: 2
- Cursos ficticios: 12
- Cursos configurados: 6
- Cursos pendientes: 6
- Componentes economicos: 18
- Componentes protegidos: 3
- Contratos docentes: 3
- Asignaciones: 3
- Trabajos realizados: 3
- Tarifarios: 3
- Tarifas: 54
- Tarifarios protegidos: 1
- Costo real: S/ 14,160.00
- Remuneraciones: 0
- Desembolsos: 0

## Orden original de las pruebas

1. Preparacion de la base de datos SIMRA-TEST.
2. Creacion de datos ficticios.
3. Consultas economicas.
4. Previsualizacion economica.
5. Guardado individual inicial.
6. Modificacion individual.
7. Eliminacion individual.
8. Validacion individual.
9. Configuracion masiva.
10. Validacion masiva.
11. Creacion de trabajos ficticios.
12. Proteccion historica de componentes.
13. Proteccion integral economica mediante SQL.
14. Diagnostico final de integridad.

## Restauracion de una pagina de pruebas

Crear nuevamente el directorio src/pages/pruebas.

Copiar el archivo archivado a ese directorio,
retirando la extension final .bak.

La restauracion debe conservar el contenido original
para mantener las importaciones relativas.

Ejemplo en PowerShell:

    New-Item -ItemType Directory `
        -Path "src/pages/pruebas" -Force

    Copy-Item `
        "tests/integracion/costos-economicos/costos-economicos.astro.bak" `
        "src/pages/pruebas/costos-economicos.astro"

Antes de iniciar Astro, revisar la proteccion del entorno
y comprobar que la pagina sea compatible con el estado
actual de la base de datos.

Las paginas de escritura deben comprobar:

- import.meta.env.DEV
- import.meta.env.MODE === "test"
- Validacion del origen de las solicitudes POST
- Validaciones previas de los registros ficticios

## Advertencia sobre las pruebas

Las pruebas de integracion de escritura dependen
del estado inicial de la base de datos.

No deben ejecutarse nuevamente de manera indiscriminada
sobre una base de datos que ya contiene los resultados
de pruebas anteriores.

Para repetir el flujo completo es necesario preparar
un entorno ficticio compatible con el estado inicial
requerido por cada prueba.

Los archivos archivados representan el codigo utilizado
durante la etapa 16.5.8 y pueden requerir adaptaciones
cuando los servicios de SIMRA evolucionen.

No constituyen una suite automatizada independiente.

## Seguridad

No almacenar credenciales, claves secretas ni archivos
.env dentro del directorio de pruebas.

Los archivos archivados no deben exponerse como rutas
publicas de la aplicacion.

## Estado

Pruebas de integracion confirmadas por el operador
durante el desarrollo de la etapa 16.5.8 de SIMRA.

Archivadas para referencia tecnica y futuras pruebas
de regresion.
