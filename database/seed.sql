-- =============================================================================
-- Avícola Los Andes — Datos Semilla Realistas (Colombia, COP)
-- Ejecutar después de database/schema.sql
-- =============================================================================

INSERT INTO categorias (id, nombre, slug, descripcion, activo) VALUES
    (1, 'Pollo Entero', 'pollo-entero', 'Pollos enteros frescos seleccionados, limpios y listos para asar, hornear o sudar.', TRUE),
    (2, 'Pechugas y Filetes', 'pechugas-y-filetes', 'Cortes magros de pechuga fresca con hueso o fileteados al día.', TRUE),
    (3, 'Presas y Perniles', 'presas-y-perniles', 'Perniles completos, muslos y contramuslos jugosos ideales para almuerzos familiares.', TRUE),
    (4, 'Alas y Picadas', 'alas-y-picadas', 'Alas frescas seleccionadas para parrilla, freidora de aire o reuniones.', TRUE),
    (5, 'Menudencias y Caldos', 'menudencias-y-caldos', 'Menudencias frescas higiénicamente empacadas para caldos y sancochos tradicionales.', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO productos (
    id, categoria_id, nombre, slug, descripcion, tipo_corte,
    presentacion, peso_gramos, precio_cop, stock_unidades, disponible, imagen_url
) VALUES
    (
        1, 1,
        'Pollo Campesino Entero Sin Vísceras',
        'pollo-campesino-entero-sin-visceras',
        'Pollo campesino de crianza tradicional, piel dorada natural y carne firme para preparaciones caseras.',
        'Entero', 'Unidad ~1.8 kg', 1800, 22900, 18, TRUE, '/images/cuts/pollo-entero.svg'
    ),
    (
        2, 1,
        'Pollo Asadero Entero Calibrado',
        'pollo-asadero-entero-calibrado',
        'Pollo entero calibrado de cocción uniforme, ideal para horno, brasa o preparación al carbón.',
        'Entero', 'Unidad ~1.5 kg', 1500, 19500, 24, TRUE, '/images/cuts/pollo-entero.svg'
    ),
    (
        3, 2,
        'Pechuga Entera con Hueso y Piel',
        'pechuga-entera-con-hueso-y-piel',
        'Pechuga fresca entera que conserva su jugosidad natural en caldos, sudados y horno.',
        'Pechuga', 'Bandeja 900 g', 900, 16800, 30, TRUE, '/images/cuts/pechuga.svg'
    ),
    (
        4, 2,
        'Filete de Pechuga Deshuesado',
        'filete-de-pechuga-deshuesado',
        'Filetes limpios, sin piel y porcionados manualmente, listos para plancha o sartén.',
        'Pechuga', 'Bandeja 500 g', 500, 14500, 35, TRUE, '/images/cuts/pechuga.svg'
    ),
    (
        5, 3,
        'Pernil Completo (Muslo + Contramuslo)',
        'pernil-completo-muslo-contramuslo',
        'Presas frescas de pernil completo con excelente sabor para guisos, horno o freidora.',
        'Muslo y Contramuslo', 'Paquete 1 kg', 1000, 14200, 28, TRUE, '/images/cuts/muslos.svg'
    ),
    (
        6, 3,
        'Contramuslos Deshuesados para Asar',
        'contramuslos-deshuesados-para-asar',
        'Contramuslos tiernos sin hueso, marinables fácilmente para asados rápidos.',
        'Muslo y Contramuslo', 'Bandeja 500 g', 500, 11900, 22, TRUE, '/images/cuts/muslos.svg'
    ),
    (
        7, 4,
        'Alas Enteras Frescas x 1 kg',
        'alas-enteras-frescas-1-kg',
        'Alas enteras frescas seleccionadas por tamaño uniforme para BBQ, apanado o parrilla.',
        'Alas', 'Paquete 1 kg', 1000, 15600, 25, TRUE, '/images/cuts/alas.svg'
    ),
    (
        8, 5,
        'Menudencias Surtidas para Sancocho',
        'menudencias-surtidas-para-sancocho',
        'Selección fresca de mollejas, corazones, hígados y pescuezos limpios para fondos y sancochos.',
        'Menudencias', 'Bandeja 500 g', 500, 5800, 40, TRUE, '/images/cuts/menudencias.svg'
    )
ON CONFLICT (id) DO NOTHING;

INSERT INTO pedidos (
    id, codigo_pedido, producto_id, cliente_nombre, cliente_telefono,
    cliente_email, direccion_entrega, cantidad, precio_unitario_cop,
    total_cop, estado, notas
) VALUES
    (
        1, 'PED-2026-0001', 4, 'María Fernanda Gómez', '3104567890',
        'maria.gomez@ejemplo.co', 'Cra 5 # 12-40 Apto 401, Neiva, Huila',
        2, 14500, 29000, 'pendiente', 'Entregar en horario de la mañana'
    ),
    (
        2, 'PED-2026-0002', 1, 'Carlos Andrés Martínez', '3157891234',
        'carlos.martinez@ejemplo.co', 'Calle 21 # 8-25 Casa 3, Neiva, Huila',
        1, 22900, 22900, 'confirmado', 'Timbrar en portería norte'
    ),
    (
        3, 'PED-2026-0003', 7, 'Laura Sofía Rodríguez', '3203345566',
        '', 'Av. La Toma # 14-15 Torre 2 Apto 304, Neiva, Huila',
        3, 15600, 46800, 'en_preparacion', 'Empacar en bolsas separadas de 1 kg'
    ),
    (
        4, 'PED-2026-0004', 5, 'Jorge Iván Castellanos', '3019987766',
        'jorge.castellanos@ejemplo.co', 'Carrera 7 # 10-18 Oficina 202, Neiva, Huila',
        2, 14200, 28400, 'entregado', 'Pedido entregado sin novedad'
    )
ON CONFLICT (id) DO NOTHING;

-- Sincronización obligatoria de secuencias IDENTITY en PostgreSQL
SELECT setval(pg_get_serial_sequence('categorias', 'id'), COALESCE((SELECT MAX(id) FROM categorias), 1));
SELECT setval(pg_get_serial_sequence('productos', 'id'), COALESCE((SELECT MAX(id) FROM productos), 1));
SELECT setval(pg_get_serial_sequence('pedidos', 'id'), COALESCE((SELECT MAX(id) FROM pedidos), 1));
