#!/usr/bin/env python3
"""
Genera demo/seed.json: los datos INVENTADOS de la demo pública (DEMO=1).

Nada de aquí sale de datos reales: nombres, importes, bancos, músicos y asignaturas son de ejemplo.
Las fechas son relativas a ANCHOR; al abrir la demo se mueven para que ANCHOR sea «hoy» (src/core/backend/demo.ts).

    python3 scripts/demo_seed.py > demo/seed.json
"""
import json
import random
import uuid
from datetime import date, timedelta

ANCHOR = date(2026, 11, 30)
rnd = random.Random(2026)
NS = uuid.UUID('6f1c0d3e-0000-4000-8000-000000000000')


def uid(*key):
    return str(uuid.uuid5(NS, '/'.join(map(str, key))))


def d(days):
    """Fecha ANCHOR + days en YYYY-MM-DD"""
    return (ANCHOR + timedelta(days=days)).isoformat()


def month(offset):
    y, m = ANCHOR.year, ANCHOR.month + offset
    while m < 1:
        y, m = y - 1, m + 12
    return f'{y}-{m:02d}'


T = {}

# ---------------- Economía (econ_*) ----------------
eco = {'Personal': uid('eco', 'p'), 'Universidad': uid('eco', 'u')}
T['econ_economies'] = [
    {'id': eco['Personal'], 'name': 'Personal', 'color': '#3b82f6', 'settlement': False, 'settlement_label': '', 'sort': 0},
    {'id': eco['Universidad'], 'name': 'Universidad', 'color': '#10b981', 'settlement': True, 'settlement_label': 'Mis padres', 'sort': 1},
]
cats = [
    ('Supermercado', 'expense', '#22c55e', '🛒'), ('Comer fuera', 'expense', '#f97316', '🍔'),
    ('Transporte', 'expense', '#0ea5e9', '🚌'), ('Ocio', 'expense', '#a855f7', '🎬'),
    ('Ropa', 'expense', '#ec4899', '👕'), ('Salud', 'expense', '#ef4444', '💊'),
    ('Suscripciones', 'expense', '#6366f1', '📺'), ('Piso', 'expense', '#64748b', '🏠'),
    ('Material', 'expense', '#eab308', '📚'), ('Gimnasio', 'expense', '#14b8a6', '🏋️'),
    ('Trabajo', 'income', '#16a34a', '💼'), ('Eventos', 'income', '#d97706', '🎻'),
    ('Paga', 'income', '#0891b2', '👪'), ('Regalo', 'income', '#db2777', '🎁'),
    ('Préstamo', 'expense', '#f59e0b', '🤝'), ('Regalo a medias', 'expense', '#f43f5e', '🎀'),
    ('Inversión', 'income', '#ca8a04', '📈'),
]
cat = {n: uid('cat', n) for n, *_ in cats}
T['econ_categories'] = [
    {'id': cat[n], 'name': n, 'kind': k, 'color': c, 'icon': i, 'sort': s, 'archived': False}
    for s, (n, k, c, i) in enumerate(cats)
]
rec = [  # (clave, libreta, tipo, concepto, categoría, importe, día)
    ('gym', 'Personal', 'expense', 'Cuota del gimnasio', 'Gimnasio', 29.9, 3),
    ('music', 'Personal', 'expense', 'Música en streaming', 'Suscripciones', 6.99, 12),
    ('rent', 'Universidad', 'expense', 'Alquiler de la habitación', 'Piso', 250, 1),
]
T['econ_recurring'] = [
    {'id': uid('rec', k), 'economy_id': eco[e], 'kind': kind, 'description': desc, 'category_id': cat[c], 'amount': a,
     'day': day, 'start_month': month(-5), 'end_month': None, 'last_month': month(0), 'active': True}
    for k, e, kind, desc, c, a, day in rec
]
tx = []


def add_tx(eco_name, kind, day_offset, desc, c, amount, fixed=False, rec_key=None, debt=False):
    row = {'id': uid('tx', len(tx)), 'economy_id': eco[eco_name], 'kind': kind, 'date': d(day_offset), 'description': desc,
           'category_id': cat[c] if c else None, 'amount': round(amount, 2), 'is_fixed': fixed,
           'recurring_id': uid('rec', rec_key) if rec_key else None}
    if debt:
        row['is_debt_payment'] = True
    tx.append(row)


everyday = [
    ('Supermercado', ['Compra semanal', 'Fruta y verdura', 'Compra grande']),
    ('Comer fuera', ['Menú del día', 'Cena con amigos', 'Café y tostada', 'Pizza']),
    ('Transporte', ['Abono de bus', 'Gasolina', 'Tren a casa']),
    ('Ocio', ['Cine', 'Concierto', 'Escape room', 'Bolera']),
    ('Ropa', ['Zapatillas', 'Camiseta', 'Chaqueta']),
    ('Salud', ['Farmacia', 'Proteína en polvo']),
]
for back in range(5, -1, -1):
    first = date.fromisoformat(month(-back) + '-01')
    off = (first - ANCHOR).days
    last_day = 30 if back else 29
    for k, e, kind, desc, c, a, day in rec:
        if off + day - 1 <= 0:
            add_tx(e, kind, off + day - 1, desc, c, a, True, k)
    if off <= 0:
        add_tx('Personal', 'income', off + 4, 'Clases particulares', 'Trabajo', rnd.choice([380, 420, 460]))
        add_tx('Universidad', 'income', off, 'Pago de mis padres (piso)', 'Paga', 250)
        if back < 5:
            add_tx('Universidad', 'income', off, 'Pago de lo que me debían', 'Paga', rnd.uniform(95, 125), debt=True)
    for _ in range(rnd.randint(14, 18)):
        day = rnd.randint(0, last_day - 1)
        if off + day > 0:
            continue
        c, names = rnd.choice(everyday)
        lo, hi = {'Supermercado': (18, 55), 'Comer fuera': (6, 28), 'Transporte': (5, 40), 'Ocio': (8, 30), 'Ropa': (15, 60), 'Salud': (4, 30)}[c]
        e = 'Universidad' if c in ('Supermercado', 'Transporte') and rnd.random() < 0.5 else 'Personal'
        add_tx(e, 'expense', off + day, rnd.choice(names), c, rnd.uniform(lo, hi))
    for _ in range(2):
        day = rnd.randint(0, last_day - 1)
        if off + day <= 0:
            add_tx('Universidad', 'expense', off + day, rnd.choice(['Apuntes impresos', 'Libro de texto', 'Calculadora']), 'Material', rnd.uniform(4, 35))
add_tx('Personal', 'income', -40, 'Boda en la finca (mi parte)', 'Eventos', 180)
add_tx('Personal', 'income', -12, 'Ceremonia civil (mi parte)', 'Eventos', 120)
add_tx('Personal', 'income', -75, 'Regalo de cumpleaños', 'Regalo', 50)

# Patrimonio. El fondo indexado se va llenando con un traspaso al mes desde la cuenta nómina
# (aportado vs. beneficio); la cuenta ahorro da intereses y el fondo un dividendo y una comisión.
ents = [('Banco Norte', '#2563eb', [('current', 'Cuenta nómina', 1450), ('savings', 'Cuenta ahorro', 3200)]),
        ('Bróker Ejemplo', '#d97706', [('investment', 'Fondo indexado mundial', None), ('investment', 'Acciones europeas', None),
                                       ('cash', 'Liquidez', 150)]),
        ('Hucha de casa', '#059669', [('cash', 'Efectivo', 85)])]
plans = {  # inversión: (lo que había al empezar, aportación mensual, rentabilidad mensual mín./máx.)
    'Fondo indexado mundial': (1200, 150, (-0.02, 0.045)),
    'Acciones europeas': (800, 0, (-0.05, 0.05)),
}
T['econ_entities'], T['econ_positions'], T['econ_snapshots'], T['econ_wealth_moves'] = [], [], [], []
pos = {}
for s, (name, color, positions) in enumerate(ents):
    eid = uid('ent', name)
    T['econ_entities'].append({'id': eid, 'name': name, 'notes': '', 'sort': s, 'color': color})
    for typ, label, bal in positions:
        pid = uid('pos', name, label)
        pos[label] = pid
        history = []
        if label in plans:
            start_v, monthly, (lo, hi) = plans[label]
            v = start_v
            for back in range(6, -1, -1):
                if back < 6:
                    v = v * (1 + rnd.uniform(lo, hi)) + monthly
                history.append((-back * 30, round(v, 2)))
            bal = history[-1][1]
        else:
            v = bal * 0.8
            for back in range(6, -1, -1):
                v = bal if back == 0 else v * (1 + rnd.uniform(0, 0.05))
                history.append((-back * 30, round(v, 2)))
        for off, b in history:
            T['econ_snapshots'].append({'id': uid('snap', pid, off), 'position_id': pid, 'date': d(off), 'balance': b})
        T['econ_positions'].append({'id': pid, 'entity_id': eid, 'type': typ, 'label': label, 'balance': bal, 'notes': '',
                                    'updated_at': d(0)})


def move(key, kind, off, frm, to, amount, notes='', tx_id=None):
    T['econ_wealth_moves'].append({'id': uid('wm', key), 'kind': kind, 'date': d(off), 'from_position_id': pos.get(frm),
                                   'to_position_id': pos.get(to), 'amount': round(amount, 2), 'tx_id': tx_id, 'notes': notes})


for label, (start_v, monthly, _) in plans.items():
    move(('open', label), 'opening', -180, None, label, start_v, 'Lo que tenía al empezar a apuntarlo')
for back in range(5, -1, -1):
    move(('fund', back), 'transfer', -back * 30, 'Cuenta nómina', 'Fondo indexado mundial', 150, 'Aportación mensual')
    move(('int', back), 'yield', -back * 30, 'Cuenta ahorro', None, 3200 * 0.02 / 12, 'Intereses')
move('ahorro', 'transfer', -75, 'Cuenta nómina', 'Cuenta ahorro', 200, 'Para el colchón')
move('fee', 'yield', -100, 'Fondo indexado mundial', None, -1.5, 'Comisión de custodia')
div_tx = uid('tx', 'dividendo')
tx.append({'id': div_tx, 'economy_id': eco['Personal'], 'kind': 'income', 'date': d(-45), 'description': 'Dividendo: Acciones europeas',
           'category_id': cat['Inversión'], 'amount': 14.2, 'is_fixed': False, 'recurring_id': None})
move('div', 'yield', -45, 'Acciones europeas', 'Liquidez', 14.2, 'Dividendo', div_tx)

# Lo que me deben: un préstamo, un regalo a medias (uno ya pagó por Bizum) y una lista de cobro
loan_tx, gift_tx, bizum_tx = uid('tx', 'prestamo'), uid('tx', 'regalo'), uid('tx', 'bizum')
tx.append({'id': loan_tx, 'economy_id': eco['Personal'], 'kind': 'expense', 'date': d(-9), 'description': 'Entradas del concierto',
           'category_id': cat['Préstamo'], 'amount': 45, 'is_fixed': False, 'recurring_id': None,
           'owed_amount': 45, 'owed_split': [{'person': 'Marta', 'amount': 45, 'paid_at': None}]})
tx.append({'id': gift_tx, 'economy_id': eco['Personal'], 'kind': 'expense', 'date': d(-6), 'description': 'Regalo de cumpleaños de Pablo',
           'category_id': cat['Regalo a medias'], 'amount': 90, 'is_fixed': False, 'recurring_id': None, 'owed_amount': 60,
           'notes': 'Auriculares; lo pagamos entre tres',
           'owed_split': [{'person': 'Lucía', 'amount': 30, 'paid_at': None},
                          {'person': 'Hugo', 'amount': 30, 'paid_at': None, 'paid_by': [{'tx': bizum_tx, 'amount': 30}]}]})
tx.append({'id': bizum_tx, 'economy_id': eco['Personal'], 'kind': 'income', 'date': d(-4), 'description': 'Bizum de Hugo',
           'category_id': None, 'amount': 30, 'is_fixed': False, 'recurring_id': None, 'owed_amount': 30, 'owed_by': 'Hugo'})
bill = uid('bill', 'amazon')
T['econ_bills'] = [
    {'id': bill, 'title': 'Pedidos de Amazon', 'person': 'Lucía', 'note': 'Me lo puedes pasar por Bizum', 'date': d(-3),
     'paid_at': None, 'tx_id': None},
    {'id': uid('bill', 'cena'), 'title': 'Cena de clase', 'person': 'Hugo', 'note': '', 'date': d(-35), 'paid_at': d(-30), 'tx_id': None},
]
T['econ_bill_items'] = [
    {'id': uid('bi', 1), 'bill_id': bill, 'description': 'Funda del móvil', 'amount': 12.99, 'date': d(-14), 'link': '', 'sort': 0},
    {'id': uid('bi', 2), 'bill_id': bill, 'description': 'Cable USB-C', 'amount': 8.5, 'date': d(-10), 'link': '', 'sort': 1},
    {'id': uid('bi', 3), 'bill_id': bill, 'description': 'Parte del regalo de Pablo', 'amount': 30, 'date': d(-6), 'link': '', 'sort': 2,
     'tx_id': gift_tx},
    {'id': uid('bi', 4), 'bill_id': uid('bill', 'cena'), 'description': 'Cena', 'amount': 22, 'date': d(-35), 'link': '', 'sort': 0},
]

# Devoluciones a tiendas: una por tramitar (con fecha límite), una tramitada y una ya reembolsada
ret_specs = [('jacket', 'Chaqueta', 'Tienda de ropa', 49.95, -5, 'pending', None, None, 9, 'Punto de recogida del barrio'),
             ('mouse', 'Ratón inalámbrico', 'Amazon', 24.99, -12, 'sent', -8, None, 18, 'Locker de la estación'),
             ('boots', 'Botas de montaña', 'Tienda de deporte', 64.9, -40, 'refunded', -36, -30, None, 'En tienda')]
T['econ_returns'] = []
for key, desc, store, amount, off, status, sent, refunded, deadline, place in ret_specs:
    tid = uid('tx', 'ret', key)
    tx.append({'id': tid, 'economy_id': eco['Personal'], 'kind': 'expense', 'date': d(off), 'description': desc,
               'category_id': cat['Ropa'] if key != 'mouse' else cat['Material'], 'amount': amount, 'is_fixed': False,
               'recurring_id': None})
    T['econ_returns'].append({'id': uid('ret', key), 'economy_id': eco['Personal'], 'tx_id': tid, 'description': desc, 'store': store,
                              'amount': amount, 'date': d(off), 'status': status, 'sent_at': d(sent) if sent is not None else None,
                              'refunded_at': d(refunded) if refunded is not None else None, 'notes': '',
                              'deadline': d(deadline) if deadline is not None else None, 'place': place})
T['econ_transactions'] = sorted(tx, key=lambda r: r['date'])
T['econ_settings'] = {'savings_mode': 'fixed', 'savings_value': 150, 'invest_mode': 'percent', 'invest_value': 10, 'currency': 'EUR'}

# ---------------- Salud y gimnasio (health_*) ----------------
exercises = [  # nombre, grupo, modo, paso, peso inicial
    ('Press banca', 'Pecho', 'weight', 2.5, 50), ('Press inclinado con mancuernas', 'Pecho', 'weight', 2, 18),
    ('Fondos asistidos', 'Pecho', 'assisted', 5, 35), ('Jalón al pecho', 'Espalda', 'weight', 5, 45),
    ('Remo con barra', 'Espalda', 'weight', 2.5, 40), ('Dominadas', 'Espalda', 'reps', 1, None),
    ('Sentadilla', 'Pierna', 'weight', 5, 60), ('Prensa', 'Pierna', 'weight', 10, 120),
    ('Curl femoral', 'Pierna', 'weight', 5, 35), ('Press militar', 'Hombros', 'weight', 2.5, 30),
    ('Elevaciones laterales', 'Hombros', 'weight', 1, 8), ('Curl de bíceps', 'Brazo', 'weight', 1, 12),
    ('Extensión de tríceps en polea', 'Brazo', 'weight', 2.5, 20),
]
ex = {n: uid('ex', n) for n, *_ in exercises}
T['health_exercises'] = [{'id': ex[n], 'name': n, 'muscle': m, 'mode': mo, 'step': st, 'archived': False} for n, m, mo, st, _ in exercises]
routines = [
    ['Press banca', 'Press inclinado con mancuernas', 'Fondos asistidos', 'Extensión de tríceps en polea'],
    ['Jalón al pecho', 'Remo con barra', 'Dominadas', 'Curl de bíceps'],
    ['Sentadilla', 'Prensa', 'Curl femoral'],
    ['Press militar', 'Elevaciones laterales', 'Curl de bíceps', 'Extensión de tríceps en polea'],
]
start = {n: w for n, _, _, _, w in exercises}
step = {n: st for n, _, _, st, _ in exercises}
mode = {n: mo for n, _, mo, _, _ in exercises}
T['health_sessions'], T['health_sets'] = [], []
r = 0
for off in range(-56, 1):
    wd = (ANCHOR + timedelta(days=off)).weekday()
    if wd not in (0, 1, 3, 4) or (off < -2 and rnd.random() < 0.1):
        continue
    sid = uid('ses', off)
    T['health_sessions'].append({'id': sid, 'date': d(off), 'note': rnd.choice(['', '', '', 'Buen día', 'Algo cansado'])})
    weeks = (off + 56) // 7
    for i, name in enumerate(routines[r % 4]):
        for p in range(1, 4):
            if mode[name] == 'reps':
                w, reps = None, max(3, 5 + weeks // 2 - (p - 1))
            elif mode[name] == 'assisted':
                w, reps = max(0, start[name] - step[name] * (weeks // 3)), 8
            else:
                w, reps = start[name] + step[name] * (weeks // 3), rnd.choice([8, 10, 10, 12]) - (p - 1)
            T['health_sets'].append({'id': uid('set', off, name, p), 'session_id': sid, 'exercise_id': ex[name], 'position': p,
                                     'reps': reps, 'weight': w, 'note': '',
                                     'created_at': f'{d(off)}T18:{i * 10 + p * 2:02d}:00Z'})
    r += 1
T['health_weights'] = [{'id': uid('kg', off), 'date': d(off), 'kg': round(76.5 - (off + 84) * 0.03 + rnd.uniform(-0.3, 0.3), 1), 'note': ''}
                       for off in range(-84, 1, 7)]
T['health_daily'] = [{'id': uid('day', off), 'date': d(off), 'creatine': rnd.random() < 0.85, 'pill': rnd.random() < 0.9,
                      'insulin': rnd.random() < 0.9, 'water': rnd.randint(4, 9)} for off in range(-45, 0)]
T['health_settings'] = {'water_glass_ml': 250, 'water_goal': 8}

# ---------------- Universidad (uni_*) ----------------
subjects = [('Redes de Computadores', '#0ea5e9'), ('Bases de Datos', '#22c55e'), ('Ingeniería del Software', '#f97316'),
            ('Sistemas Operativos', '#a855f7'), ('Inteligencia Artificial', '#ef4444')]
sub = {n: uid('sub', n) for n, _ in subjects}
T['uni_subjects'] = [{'id': sub[n], 'name': n, 'color': c, 'archived': False} for n, c in subjects]
slots = [('Redes de Computadores', 1, '09:00', '11:00', 'teoria', 'Aula 1.04'), ('Redes de Computadores', 3, '15:00', '17:00', 'lab', 'Lab 2'),
         ('Bases de Datos', 1, '11:30', '13:30', 'teoria', 'Aula 1.04'), ('Bases de Datos', 4, '09:00', '11:00', 'lab', 'Lab 1'),
         ('Ingeniería del Software', 2, '09:00', '11:00', 'teoria', 'Aula 2.10'), ('Ingeniería del Software', 5, '11:30', '13:30', 'lab', 'Lab 3'),
         ('Sistemas Operativos', 2, '11:30', '13:30', 'teoria', 'Aula 2.10'), ('Sistemas Operativos', 4, '15:00', '17:00', 'lab', 'Lab 2'),
         ('Inteligencia Artificial', 3, '09:00', '11:00', 'teoria', 'Aula 0.02'), ('Inteligencia Artificial', 5, '09:00', '11:00', 'lab', 'Lab 1')]
T['uni_classes'] = [{'id': uid('cls', i), 'subject_id': sub[s], 'weekday': wd, 'start_time': a, 'end_time': b, 'kind': k, 'room': room}
                    for i, (s, wd, a, b, k, room) in enumerate(slots)]
tasks = [('Redes de Computadores', -20, 'entrega', 'Lab', 'Práctica 1: captura de tráfico'), ('Redes de Computadores', 6, 'entrega', 'Lab', 'Práctica 2: subredes'),
         ('Redes de Computadores', 30, 'examen', 'Parcial', 'Parcial de teoría'), ('Bases de Datos', -10, 'entrega', 'Trabajo', 'Modelo entidad-relación'),
         ('Bases de Datos', 3, 'entrega', 'Lab', 'Consultas SQL avanzadas'), ('Bases de Datos', 44, 'examen', 'Final', 'Examen final'),
         ('Ingeniería del Software', -3, 'entrega', 'Trabajo', 'Historias de usuario del proyecto'), ('Ingeniería del Software', 9, 'entrega', 'Presentación', 'Presentación del sprint 2'),
         ('Sistemas Operativos', 1, 'entrega', 'Lab', 'Shell propia en C'), ('Sistemas Operativos', 23, 'examen', 'Parcial', 'Parcial de procesos e hilos'),
         ('Inteligencia Artificial', 13, 'entrega', 'Trabajo', 'Búsqueda A* en un laberinto'), ('Inteligencia Artificial', 37, 'examen', 'Final', 'Examen final')]
T['uni_tasks'] = [{'id': uid('task', i), 'subject_id': sub[s], 'due_date': d(o), 'kind': k, 'category': c, 'title': t, 'done': o < 0, 'note': ''}
                  for i, (s, o, k, c, t) in enumerate(tasks)]
parts = {'Redes de Computadores': [('Prácticas', 30, 8.2), ('Parcial', 30, None), ('Final', 40, None)],
         'Bases de Datos': [('Trabajo', 20, 9.0), ('Prácticas', 30, 7.5), ('Final', 50, None)],
         'Ingeniería del Software': [('Proyecto', 60, 8.0), ('Final', 40, None)],
         'Sistemas Operativos': [('Prácticas', 40, 6.8), ('Parcial', 20, None), ('Final', 40, None)],
         'Inteligencia Artificial': [('Trabajos', 40, None), ('Final', 60, None)]}
T['uni_grade_parts'] = [{'id': uid('gp', s, n), 'subject_id': sub[s], 'name': n, 'weight': w, 'grade': g, 'position': i}
                        for s, ps in parts.items() for i, (n, w, g) in enumerate(ps)]
plan = [(0, 'Sistemas Operativos', 'Terminar la shell: tuberías'), (0, 'Bases de Datos', 'Repasar JOIN y subconsultas'),
        (1, 'Bases de Datos', 'Consultas 6 a 10'), (2, 'Ingeniería del Software', 'Preparar diapositivas del sprint'),
        (3, 'Redes de Computadores', 'Cálculo de subredes'), (5, 'Inteligencia Artificial', 'Leer el enunciado de A*'),
        (-1, 'Redes de Computadores', 'Resumen tema 3')]
T['uni_plan'] = [{'id': uid('plan', i), 'subject_id': sub[s], 'date': d(o), 'text': t, 'done': o < 0} for i, (o, s, t) in enumerate(plan)]
T['uni_settings'] = {'pass_mark': 5}

# ---------------- Eventos (evt_*) ----------------
T['evt_profile'] = [{'id': uid('profile'), 'issuer_name': 'Cuarteto Aurora (demo)', 'issuer_id': '', 'city': 'Villanueva',
                     'pay_info': 'Bizum al 600 000 000', 'logo': '', 'signature': ''}]
musicians = [('Lucía Romero', 'Violín'), ('Pablo Herrera', 'Violín, Viola'), ('Irene Navarro', 'Violonchelo'),
             ('Sergio Molina', 'Piano'), ('Carmen Vidal', 'Soprano'), ('Javier Ortiz', 'Trompeta')]
mus = {n: uid('mus', n) for n, _ in musicians}
T['evt_musicians'] = [{'id': mus[n], 'name': n, 'instruments': ins, 'origin': rnd.choice(['Villanueva', 'Puerto Alto', 'Valdeloma']),
                       'phone': f'600 000 {i:03d}', 'note': '', 'avatar': ''} for i, (n, ins) in enumerate(musicians, 1)]
tags = [('Boda', 'rose'), ('Ceremonia civil', 'violet'), ('Cóctel', 'amber'), ('Empresa', 'sky')]
tag = {n: uid('tag', n) for n, _ in tags}
T['evt_tags'] = [{'id': tag[n], 'name': n, 'color': c} for n, c in tags]
events = [  # nombre, días, total, lugar, etiquetas, músicos (nombre, caché, pagado), cobros (importe, días, etiqueta, recibido)
    ('Boda de Sara y Hugo', -95, 1000, 'Ermita del Prado', ['Boda'], [('Lucía Romero', 150, True), ('Pablo Herrera', 150, True)],
     [(300, -160, 'Señal', True), (700, -95, 'Resto', True)]),
    ('Aniversario en el Hotel Mirador', -70, 500, 'Hotel Mirador', ['Cóctel'], [('Sergio Molina', 150, True)],
     [(500, -70, 'Total', True)]),
    ('Boda de Clara y Óscar', -40, 900, 'Finca Los Almendros', ['Boda'], [('Lucía Romero', 150, True), ('Irene Navarro', 150, True), ('Sergio Molina', 150, True)],
     [(300, -120, 'Señal', True), (600, -40, 'Resto', True)]),
    ('Ceremonia civil de Nuria y Dani', -12, 550, 'Ayuntamiento de Villanueva', ['Ceremonia civil'], [('Pablo Herrera', 120, True), ('Carmen Vidal', 140, False)],
     [(200, -60, 'Señal', True), (350, -12, 'Resto', True)]),
    ('Cóctel de Industrias Ejemplo', 9, 600, 'Hotel Mirador', ['Cóctel', 'Empresa'], [('Sergio Molina', 160, False), ('Javier Ortiz', 160, False)],
     [(200, -15, 'Señal', True), (400, 9, 'Resto', False)]),
    ('Boda de Elena y Marcos', 26, 1100, 'Iglesia de San Martín', ['Boda'], [('Lucía Romero', 160, False), ('Pablo Herrera', 160, False), ('Irene Navarro', 160, False), ('Carmen Vidal', 180, False)],
     [(350, -30, 'Señal', True), (750, 26, 'Resto', False)]),
    ('Boda de Andrés y Paula', 75, 950, 'Finca El Pinar', ['Boda'], [('Lucía Romero', 150, False), ('Irene Navarro', 150, False), ('Sergio Molina', 150, False)],
     [(300, -5, 'Señal', True), (650, 75, 'Resto', False)]),
    ('Bautizo (pendiente de fecha)', None, 300, '', [], [], [(300, None, 'Total', False)]),
]
T['evt_events'], T['evt_payments'], T['evt_event_musicians'], T['evt_event_tags'] = [], [], [], []
for i, (name, off, total, place, etags, ems, pays) in enumerate(events):
    eid = uid('evt', name)
    T['evt_events'].append({'id': eid, 'name': name, 'event_date': d(off) if off is not None else None, 'total': total, 'place': place,
                            'phone': f'600 000 1{i:02d}', 'requirements': 'Llegar una hora antes para probar sonido' if off is not None else '',
                            'note': '', 'econ_tx_id': None, 'econ_amount': None})
    for t in etags:
        T['evt_event_tags'].append({'id': uid('et', name, t), 'event_id': eid, 'tag_id': tag[t]})
    for m, fee, paid in ems:
        T['evt_event_musicians'].append({'id': uid('em', name, m), 'event_id': eid, 'musician_id': mus[m], 'fee': fee, 'paid_out': paid})
    for j, (amount, poff, label, received) in enumerate(pays):
        T['evt_payments'].append({'id': uid('pay', name, j), 'event_id': eid, 'amount': amount, 'date': d(poff) if poff is not None else None,
                                  'label': label, 'received': received})
evt = {e[0]: uid('evt', e[0]) for e in events}
erec = uid('erec', 'portal')
T['evt_recurring'] = [{'id': erec, 'concept': 'Anuncio en portal de bodas', 'amount': 25, 'start_month': month(-5), 'months': 12, 'day': 5}]
T['evt_expenses'] = [{'id': uid('exp', k), 'event_id': None, 'date': d((date.fromisoformat(month(-k) + '-05') - ANCHOR).days), 'concept': 'Anuncio en portal de bodas',
                      'amount': 25, 'econ_tx_id': None, 'recurring_id': erec} for k in range(5, -1, -1)]
T['evt_expenses'] += [
    {'id': uid('exp', 'gas1'), 'event_id': evt['Boda de Clara y Óscar'], 'date': d(-40), 'concept': 'Gasolina', 'amount': 32.5, 'econ_tx_id': None, 'recurring_id': None},
    {'id': uid('exp', 'cuerdas'), 'event_id': None, 'date': d(-50), 'concept': 'Cuerdas nuevas', 'amount': 45, 'econ_tx_id': None, 'recurring_id': None},
]
folders = [('Entradas', 'rose'), ('Clásicas', 'violet'), ('Pop', 'sky')]
fol = {n: uid('fol', n) for n, _ in folders}
T['evt_song_folders'] = [{'id': fol[n], 'name': n, 'color': c} for n, c in folders]
songs = [('Canon en re', 'Johann Pachelbel', 'entrada', 'Entradas'), ('Marcha nupcial', 'Felix Mendelssohn', 'salida', 'Entradas'),
         ('Aria de la suite n.º 3', 'J. S. Bach', 'ceremonia', 'Clásicas'), ('Ave María', 'Franz Schubert', 'ceremonia', 'Clásicas'),
         ('La primavera', 'Antonio Vivaldi', 'coctel', 'Clásicas'), ('Jesús, alegría de los hombres', 'J. S. Bach', 'ceremonia', 'Clásicas'),
         ('Trumpet Voluntary', 'Jeremiah Clarke', 'entrada', 'Entradas'), ('Claro de luna', 'Claude Debussy', 'coctel', 'Clásicas'),
         ('Danza húngara n.º 5', 'Johannes Brahms', 'baile', 'Clásicas'), ('Pequeña serenata nocturna', 'W. A. Mozart', 'coctel', 'Clásicas')]
T['evt_songs'] = [{'id': uid('song', t), 'title': t, 'author': a, 'moment': m, 'note': '', 'folder_id': fol[f]} for t, a, m, f in songs]
T['evt_event_songs'] = []
for name in ['Boda de Elena y Marcos', 'Boda de Clara y Óscar']:
    for p, (t, m) in enumerate([('Canon en re', 'entrada'), ('Ave María', 'ceremonia'), ('Aria de la suite n.º 3', 'ceremonia'), ('Marcha nupcial', 'salida')]):
        T['evt_event_songs'].append({'id': uid('es', name, t), 'event_id': evt[name], 'song_id': uid('song', t), 'moment': m, 'position': p})


def doc_data(client, event_date, place, total, amount, pending, pay_date, concept, issued):
    return {'client': client, 'clientId': '', 'treatment': 'D./D.ª', 'eventType': 'Boda religiosa', 'eventDate': event_date, 'time': '12:30',
            'duration': '1 hora', 'place': place, 'pack': 'Cuarteto de cuerda', 'extra': '', 'total': total, 'amount': amount, 'pending': pending,
            'method': 'Bizum', 'payDate': pay_date, 'concept': concept, 'payInfo': 'Bizum al 600 000 000', 'city': 'Villanueva', 'issuedOn': issued}


T['evt_documents'] = [
    {'id': uid('doc', 1), 'event_id': evt['Boda de Elena y Marcos'], 'kind': 'receipt', 'number': f'{ANCHOR.year}-001',
     'title': 'Justificante de la señal', 'updated_at': d(-30) + 'T12:00:00Z',
     'data': doc_data('Elena Ruiz y Marcos Gil', d(26), 'Iglesia de San Martín', 1100, 350, 750, d(-30), 'Pago de anticipo para la reserva del servicio musical', d(-30))},
    {'id': uid('doc', 2), 'event_id': evt['Boda de Andrés y Paula'], 'kind': 'deposit', 'number': f'{ANCHOR.year}-002',
     'title': 'Petición de señal', 'updated_at': d(-8) + 'T12:00:00Z',
     'data': doc_data('Andrés Prieto y Paula Sanz', d(75), 'Finca El Pinar', 950, 300, 650, d(-1), 'Señal para la reserva del servicio musical', d(-8))},
]

print(json.dumps({'anchor': ANCHOR.isoformat(), 'tables': T}, ensure_ascii=False, separators=(',', ':')))
