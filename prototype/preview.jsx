import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Workspace } from '../src/client/workspace';
import { installStyles } from '../src/client/styles';
import { dictionaries } from '../src/client/locales';
import { loadLayout } from '../src/client/layout/store';
import { EMPTY_LAYOUT, focusedGroup, makeGroup, openKeys } from '../src/client/layout/tree';
import { openSessionTab } from '../src/client/layout/actions';
import './preview.css';

// Local transcripts only. The DSH session provider and transport are absent in this preview.
const samples = [
    [
        'layout',
        'Workbench',
        'Раскладка панелей',
        'running',
        'Что будет с открытыми чатами при переходе из 2×2 в 3×2?',
        'Проверяю переходы между раскладками. Все открытые вкладки должны остаться на месте или перейти в соседнюю панель.',
        'Проверка геометрии · 4 из 6',
    ],
    [
        'api',
        'Web API',
        'Контракт API',
        'waiting',
        'Сравни две версии контракта и уточни расхождения.',
        'В новой версии поле workspaceId стало обязательным. В старых записях оно отсутствует.',
        'Считать такие записи сессиями без проекта?',
    ],
    [
        'dock',
        'Workbench',
        'Фокус и док',
        'done',
        'Проверь, к какому чату привязан правый док.',
        'Док следует за активной сессией. При сужении окна остаётся панель, в которой вы работали.',
        '12 проверок пройдено',
    ],
    [
        'board',
        'Workflow',
        'Группировка сессий',
        'running',
        'Сравни режимы на 24 сессиях с подагентами.',
        'Одноколоночная раскладка оставляет много места по бокам. Сравниваю размещение групп в два и три столбца.',
        'Расчёт ширины групп',
    ],
    [
        'theme',
        'Workbench',
        'Тёмная тема',
        'idle',
        'Что с подсказкой при перетаскивании?',
        'Цвет фона теперь берётся из темы DSH. Проверил светлую и тёмную темы.',
        '',
    ],
    [
        'tools',
        'Workflow',
        'История инструментов',
        'waiting',
        'Сверни длинную историю вызовов.',
        'В истории 128 вызовов. Вынес инструменты за рамку группы и оставил сводку по категориям.',
        'Показать 3 или 5 последних вызовов?',
    ],
    [
        'perf',
        'Workbench',
        'Профилирование',
        'done',
        'Сравни время переключения вкладок.',
        'Серия из ста переключений выполнена. Затраты главного потока снизились с 4553 до 4082 мс.',
        'Результат готов',
    ],
    [
        'schema',
        'Web API',
        'Проверка схемы',
        'idle',
        'Какие изменения затронут клиент?',
        'Существующие поля ответа сохранены. Для новых статусов потребуется обновить типы.',
        '',
    ],
];
const rows = Object.fromEntries(
    samples.map(([id, project, title, status, question, answer, detail]) => [
        id,
        { id, project, title, status, question, answer, detail },
    ])
);
const ids = Object.keys(rows);
const snapshot = { ids, byId: rows, phase: 'ready' };
const sessions = { list: { getSnapshot: () => snapshot }, binding: (id) => rows[id] };
const labels = {
    ru: [
        'Одна панель',
        'Две колонки',
        'Сетка 2×2',
        'Сетка 3×2',
        'Раскладка',
        'Отменить раскладку',
        'Ждут ответа',
        'В работе',
        'Новый результат',
        'Без активности',
        'Активных нет',
        'Перейти к чату',
        'Черновик • без отправки',
        'Панель',
        'Меню',
        'Слева',
        'Сбросить',
        'Прототип',
        'Все чаты',
        'Тема',
        'Чат',
        'Контекст',
        'Скрыть список',
        'Показать список',
        'Служебная панель прототипа',
        'Изменённая раскладка',
    ],
    en: [
        'Single pane',
        'Two columns',
        'Grid 2×2',
        'Grid 3×2',
        'Layout',
        'Undo layout',
        'Waiting',
        'Running',
        'New result',
        'Idle',
        'No activity',
        'Go to chat',
        'Draft • offline',
        'Toolbar',
        'Menu',
        'Left rail',
        'Reset',
        'Prototype',
        'All chats',
        'Theme',
        'Chat',
        'Context',
        'Hide list',
        'Show list',
        'Prototype controls',
        'Custom layout',
    ],
    zh: [
        '单面板',
        '两列',
        '网格 2×2',
        '网格 3×2',
        '布局',
        '撤销布局',
        '等待回复',
        '运行中',
        '新结果',
        '空闲',
        '暂无活动',
        '前往会话',
        '草稿 • 不发送',
        '工具栏',
        '菜单',
        '左侧栏',
        '重置',
        '原型',
        '所有会话',
        '主题',
        '聊天',
        '上下文',
        '隐藏列表',
        '显示列表',
        '原型控制',
        '自定义布局',
    ],
};
const kinds = ['waiting', 'running', 'done', 'idle'];
const marks = ['?', '◌', '✓', '–'];
const Lang = createContext('ru');
const Session = createContext(null);
const modes = [1, 2, 4, 6];
const titleFor = (lang, status) => labels[lang][6 + kinds.indexOf(status)];
function Mark({ id }) {
    const lang = useContext(Lang),
        status = rows[id].status;
    const label = titleFor(lang, status);
    return (
        <span className={'mark ' + status} role="img" aria-label={label} title={label}>
            {marks[kinds.indexOf(status)]}
        </span>
    );
}
const previewMark = (id) => <Mark id={id} />;
const split = (direction, children) => ({
    type: 'split',
    direction,
    children,
    weights: children.map(() => 1),
});
function arrange(layout, count) {
    const keys = openKeys(layout);
    if (count > keys.length) return layout;
    const active = focusedGroup(layout)?.shown;
    const groups = Array.from({ length: count }, (_, i) => {
        const group = makeGroup(keys.filter((_, index) => index % count === i));
        if (group.tabs.includes(active)) group.shown = active;
        return group;
    });
    const root =
        count === 1
            ? groups[0]
            : count === 2
              ? split('row', groups)
              : split('column', [
                    split('row', groups.slice(0, count / 2)),
                    split('row', groups.slice(count / 2)),
                ]);
    return { ...layout, root, maximized: null };
}
function initial() {
    return arrange(
        { ...EMPTY_LAYOUT, root: makeGroup(ids.map((id) => 's:' + id)), recent: ['s:layout'] },
        4
    );
}
function shape(state) {
    return JSON.stringify([state.root, state.maximized, state.locked], (k, v) =>
        k === 'shown' ? undefined : v
    );
}
function preset(node) {
    if (!node || node.collapsed) return null;
    if (node.type === 'group') return 1;
    if (node.children.length !== 2 && node.children.length !== 3) return null;
    if (node.weights.some((w) => Math.abs(w - node.weights[0]) > 0.02)) return null;
    if (node.direction === 'row')
        return node.children.every((child) => preset(child) === 1) ? node.children.length : null;
    const width = preset(node.children[0]);
    return node.children.length === 2 &&
        width > 1 &&
        width <= 3 &&
        node.children.every((child) => preset(child) === width)
        ? width * 2
        : null;
}
function Glyph({ type }) {
    const cols = type === 6 ? 3 : type === 1 ? 1 : 2;
    return (
        <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {typeof type === 'number' ? (
                <>
                    <rect x="2" y="3" width="16" height="14" rx="2" />
                    {cols === 2 ? (
                        <path d="M10 3v14" />
                    ) : cols === 3 ? (
                        <path d="M7.3 3v14M12.7 3v14" />
                    ) : null}
                    {type >= 4 && <path d="M2 10h16" />}
                </>
            ) : (
                <path
                    d={
                        {
                            undo: 'M7 4 2 9l5 5M3 9h9a5 5 0 0 1 5 5v2',
                            list: 'M3 3H17V17H3ZM8 3v14',
                            moon: 'M17 12A7.5 7.5 0 0 1 8 3a7.5 7.5 0 1 0 9 9Z',
                            sun: 'M10 1v2m0 14v2M1 10h2m14 0h2M4 4l1 1m10 10 1 1M4 16l1-1M15 5l1-1M14 10a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
                            down: 'm6 8 4 4 4-4',
                            reset: 'M3 3v5h5M3 8a7 7 0 1 1 1 6',
                        }[type]
                    }
                />
            )}
        </svg>
    );
}
function Control({ label, children, ...rest }) {
    return (
        <button type="button" aria-label={label} title={label} {...rest}>
            {children}
        </button>
    );
}
const drafts = {};
function Provider({ session, children }) {
    return <Session.Provider value={session.binding}>{children}</Session.Provider>;
}
function Chat() {
    const item = useContext(Session),
        lang = useContext(Lang),
        l = labels[lang];
    const [view, setView] = useState(0);
    return (
        <div className="sample">
            <div className="wb-views">
                {[0, 1].map((i) => (
                    <button
                        key={i}
                        className="wb-view-tab"
                        data-active={view === i ? '' : undefined}
                        onClick={() => setView(i)}
                    >
                        {l[20 + i]}
                    </button>
                ))}
            </div>
            <div className="transcript">
                {view === 0 ? (
                    <>
                        <div className="question">{item.question}</div>
                        <p>{item.answer}</p>
                        {item.detail && (
                            <div className={'detail ' + item.status}>
                                <Mark id={item.id} />
                                {item.detail}
                            </div>
                        )}
                    </>
                ) : (
                    <>
                        <strong>{item.project}</strong>
                        <p>{item.title}</p>
                        <p>{titleFor(lang, item.status)}</p>
                    </>
                )}
            </div>
            <textarea
                key={item.id}
                rows="2"
                aria-label={l[12]}
                placeholder={l[12]}
                defaultValue={drafts[item.id]}
                onChange={(event) => (drafts[item.id] = event.target.value)}
            />
        </div>
    );
}
const renderFactorySlot = () => <Chat />;
function App() {
    const [lang, language] = useState('ru'),
        l = labels[lang];
    const [variant, change] = useState('A');
    const [dark, theme] = useState(true);
    const [sidebar, showList] = useState(window.innerWidth >= 1160);
    const [menu, popup] = useState(null);
    const [history, commit] = useState(() => ({ state: loadLayout() ?? initial(), past: [] }));
    const { state, past } = history;
    const top = useRef(null),
        trigger = useRef(null);
    const active = focusedGroup(state)?.shown;
    const open = openKeys(state).map((key) => rows[key.slice(2)]);
    const waiting = open.filter((item) => item.status === 'waiting');
    const running = open.filter((item) => item.status === 'running');
    const current = state.maximized ? null : preset(state.root);
    const t = (key, values) =>
        dictionaries[lang][key]?.replace(/\{(\w+)\}/g, (_, name) => values?.[name] ?? '');
    const update = useCallback((action) => {
        commit((prev) => {
            const state = typeof action === 'function' ? action(prev.state) : action;
            if (state === prev.state) return prev;
            const past =
                shape(state) === shape(prev.state)
                    ? prev.past
                    : [...prev.past.slice(-19), prev.state];
            return { state, past };
        });
    }, []);
    const select = (id) => {
        update((prev) => openSessionTab(prev, id));
        popup(null);
        if (window.innerWidth < 900) showList(false);
        requestAnimationFrame(() =>
            document
                .querySelector('.wb-pane[data-focused=""] .wb-tab[data-active]')
                ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        );
    };
    function undo() {
        if (past.length) commit({ state: past.at(-1), past: past.slice(0, -1) });
        popup(null);
    }
    function toggle(name, e) {
        trigger.current = e.currentTarget;
        popup(menu === name ? null : name);
    }
    useEffect(() => {
        document.documentElement.lang = lang;
        document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    }, [dark, lang]);
    useEffect(() => {
        const narrow = window.matchMedia('(max-width: 899px)');
        const closeOnShrink = () => {
            if (narrow.matches) showList(false);
        };
        narrow.addEventListener('change', closeOnShrink);
        return () => narrow.removeEventListener('change', closeOnShrink);
    }, []);
    useEffect(() => {
        const outside = (e) => {
            if (!top.current?.contains(e.target)) popup(null);
        };
        const key = (e) => {
            if (e.key === 'Escape' && window.innerWidth < 900) showList(false);
            if (e.key === 'Escape' && menu) {
                popup(null);
                trigger.current?.focus();
            }
            if (
                (e.ctrlKey || e.metaKey) &&
                e.key.toLowerCase() === 'z' &&
                !e.target.closest('textarea,input,[contenteditable=true]')
            ) {
                e.preventDefault();
                undo();
            }
        };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', key);
        return () => {
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('keydown', key);
        };
    });
    const controls = modes.map((n, i) => (
        <Control
            key={n}
            label={l[i]}
            disabled={open.length < n}
            aria-pressed={current === n}
            onClick={() => {
                if (current !== n) update(arrange(state, n));
                popup(null);
            }}
        >
            <Glyph type={n} />
            {variant === 'B' && l[i]}
        </Control>
    ));
    return (
        <Lang.Provider value={lang}>
            <div className="lab" data-mode={variant}>
                <main>
                    {sidebar && (
                        <aside>
                            <div className="listTitle">
                                <strong>{l[18]}</strong>
                                <Control label={l[22]} onClick={() => showList(false)}>
                                    <Glyph type="list" />
                                </Control>
                            </div>
                            {['Workbench', 'Workflow', 'Web API'].map((project) => (
                                <section key={project}>
                                    <h3>{project}</h3>
                                    {Object.values(rows)
                                        .filter((item) => item.project === project)
                                        .map((item) => (
                                            <button
                                                key={item.id}
                                                className="row"
                                                aria-current={active === 's:' + item.id}
                                                draggable
                                                data-row-key={'session:' + item.id}
                                                onClick={() => select(item.id)}
                                            >
                                                <Mark id={item.id} />
                                                {item.title}
                                            </button>
                                        ))}
                                </section>
                            ))}
                        </aside>
                    )}
                    {sidebar && (
                        <button
                            className="scrim"
                            aria-label={l[22]}
                            onClick={() => showList(false)}
                        />
                    )}
                    <section className="work">
                        <header ref={top}>
                            {!sidebar && (
                                <Control label={l[23]} onClick={() => showList(true)}>
                                    <Glyph type="list" />
                                </Control>
                            )}
                            {variant === 'B' ? (
                                <Control
                                    label={l[4]}
                                    aria-expanded={menu === 'layouts'}
                                    onClick={(e) => toggle('layouts', e)}
                                >
                                    <Glyph type={current ?? 4} />
                                    {l[4]}
                                    <Glyph type="down" />
                                </Control>
                            ) : (
                                <div className="presets">{controls}</div>
                            )}
                            <Control
                                label={l[5] + ' · Ctrl+Z'}
                                disabled={!past.length}
                                onClick={undo}
                            >
                                <Glyph type="undo" />
                            </Control>
                            <span className="spring" />
                            {running.length > 0 && (
                                <Control
                                    label={l[7]}
                                    className="count running"
                                    aria-expanded={menu === 'running'}
                                    onClick={(e) => toggle('running', e)}
                                >
                                    <Mark id={running[0].id} />
                                    <span>{l[7]}</span>
                                    {running.length}
                                </Control>
                            )}
                            {waiting.length > 0 && (
                                <Control
                                    label={l[6]}
                                    className="count waiting"
                                    aria-expanded={menu === 'waiting'}
                                    onClick={(e) => toggle('waiting', e)}
                                >
                                    <Mark id={waiting[0].id} />
                                    <span>{l[6]}</span>
                                    {waiting.length}
                                </Control>
                            )}
                            {menu && (
                                <div className={'popover wb-menu ' + menu}>
                                    {menu === 'layouts'
                                        ? controls
                                        : (menu === 'waiting' ? waiting : running).map((item) => (
                                              <button key={item.id} onClick={() => select(item.id)}>
                                                  <Mark id={item.id} />
                                                  <span>
                                                      {item.title}
                                                      <small>
                                                          {item.project} · {item.detail}
                                                      </small>
                                                  </span>
                                              </button>
                                          ))}
                                </div>
                            )}
                        </header>
                        <Workspace
                            previewLayout={[state, update]}
                            previewMark={previewMark}
                            sessions={sessions}
                            SessionProvider={Provider}
                            renderFactorySlot={renderFactorySlot}
                            t={t}
                        />
                    </section>
                </main>
                <footer aria-label={l[24]}>
                    <small>{l[17]} · B</small>
                    <div className="variants">
                        {['A', 'B', 'C'].map((v, i) => (
                            <Control
                                key={v}
                                label={l[13 + i]}
                                aria-pressed={variant === v}
                                onClick={() => {
                                    change(v);
                                    popup(null);
                                }}
                            >
                                {v}
                                <span>{l[13 + i]}</span>
                            </Control>
                        ))}
                    </div>
                    <span className="spring" />
                    <Control
                        label={l[16]}
                        onClick={() => {
                            update(initial());
                            popup(null);
                        }}
                    >
                        <Glyph type="reset" />
                        <span>{l[16]}</span>
                    </Control>
                    <select
                        aria-label="Language"
                        value={lang}
                        onChange={(e) => language(e.target.value)}
                    >
                        <option value="ru">RU</option>
                        <option value="en">EN</option>
                        <option value="zh">中文</option>
                    </select>
                    <Control label={l[19]} onClick={() => theme(!dark)}>
                        <Glyph type={dark ? 'sun' : 'moon'} />
                    </Control>
                </footer>
            </div>
        </Lang.Provider>
    );
}
installStyles();
createRoot(document.getElementById('preview')).render(<App />);
