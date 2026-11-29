# SIMRA - Fase 1 (borrador de migracion)
Ejecutar 001_schema.sql y luego 002_catalogos.sql una sola vez en un proyecto Supabase vacio. Ejecutar 003_verificacion.sql para revisar RLS, permisos y totales. No ejecutar nuevamente las migraciones ya aplicadas. No cargar datos reales hasta verificar seguridad e integridad.

## Diccionario funcional
- semestres: periodos academicos; facultades, escuelas, cursos: jerarquia institucional.
- estados_curso: catalogo vacio configurable; cursos_semestre: instancia semestral del curso, carpeta y estado.
- docentes, tipos_contrato, docentes_contratos: identidad y contratos multiples; responsabilidades, asignaciones: labor por docente, curso semestral y contrato.
- tarifarios, tarifas: versiones y valores por componente y tramo; componentes_curso: cantidades y valores historicos previstos.
- trabajos_realizados: actividad efectuada; remuneraciones: monto reconocido y estado administrativo; desembolsos: pagos reales independientes.
- presupuestos: asignacion por semestre; asesores, pagos_asesores: responsable, escuela, semestre y cantidad.
- disenadores, tipos_recurso, recursos_curso, tarifas_recursos, trabajos_diseno: recursos y costos configurables; trabajos_extras: otros trabajos.
Todas las tablas tienen fechas de creacion y actualizacion. Las FK no tienen borrado en cascada. Los clientes anon y authenticated no tienen acceso; el servidor tiene permisos limitados y debe autorizar cada solicitud antes de usar su clave secreta. No publicar la aplicacion sin control de acceso.

## Pendientes antes de produccion
Validacion real en PostgreSQL/Supabase; reglas de inmutabilidad de antecedentes y correcciones auditadas, control de pagos concurrentes, consistencia al cambiar registros padre, duplicidad de trabajos, creditos fraccionarios entre tramos, definicion de gasto devengado vs desembolsado, clasificacion sin doble conteo de extras y diseno, estados de curso y formulas pendientes del reporte 3. No se implementan calculos definitivos en esta fase. Los ejemplos Rise/Ebook no se convierten en tarifas universales. La clave secreta omite RLS: mantenerla exclusivamente en servidor. Las fechas de auditoria no identifican al operador; incorporar identidad cuando se defina acceso.
