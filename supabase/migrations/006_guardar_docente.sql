BEGIN;
CREATE FUNCTION public.guardar_docente(
  p_id uuid, p_nombres text, p_apellidos text, p_correo text,
  p_celular text, p_contratos uuid[]
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id uuid;
BEGIN
  IF p_nombres IS NULL OR length(btrim(p_nombres)) NOT BETWEEN 1 AND 150
     OR p_apellidos IS NULL OR length(btrim(p_apellidos)) NOT BETWEEN 1 AND 150 THEN
    RAISE EXCEPTION 'Nombres y apellidos invalidos' USING ERRCODE = '22023';
  END IF;
  IF p_contratos IS NULL OR cardinality(p_contratos) = 0
     OR EXISTS (SELECT 1 FROM unnest(p_contratos) AS x(id)
                WHERE x.id IS NULL OR NOT EXISTS (SELECT 1 FROM public.tipos_contrato t WHERE t.id=x.id)) THEN
    RAISE EXCEPTION 'Seleccione contratos validos' USING ERRCODE = '22023';
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.docentes(nombres,apellidos,correo,celular)
    VALUES(btrim(p_nombres),btrim(p_apellidos),nullif(btrim(p_correo),''),nullif(btrim(p_celular),''))
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.docentes SET nombres=btrim(p_nombres),apellidos=btrim(p_apellidos),
      correo=nullif(btrim(p_correo),''),celular=nullif(btrim(p_celular),'')
    WHERE id=p_id RETURNING id INTO v_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Docente no encontrado' USING ERRCODE='P0002'; END IF;
  END IF;
  INSERT INTO public.docentes_contratos(docente_id,contrato_id)
  SELECT v_id,x.id FROM unnest(p_contratos) AS x(id)
  ON CONFLICT (docente_id,contrato_id) DO NOTHING;
  -- La FK existente de asignaciones impide retirar contratos utilizados.
  DELETE FROM public.docentes_contratos
  WHERE docente_id=v_id AND NOT (contrato_id=ANY(p_contratos));
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.guardar_docente(uuid,text,text,text,text,uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.guardar_docente(uuid,text,text,text,text,uuid[]) TO service_role;
COMMIT;
