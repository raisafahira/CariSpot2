import { useEffect, useState, useCallback } from 'react';
import { apiRequest } from './services/api';
import { MapPin, Plug, Wifi, RefreshCw, LogOut } from 'lucide-react';
import './index.css';

const CROWD = { SEPI: 'Sepi', SEDANG: 'Sedang', RAMAI: 'Ramai' };
const WIFI = { LAMBAT: 'Lambat', SEDANG: 'Sedang', CEPAT: 'Cepat' };
const emptyReport = {
    crowd_level: 'SEPI',
    socket_available: 'Y',
    wifi_speed: 'CEPAT',
    wifi_mbps: ''
};

const formatTime = (value) => new Date(value).toLocaleString('id-ID');

function App() {
    const [loggedIn, setLoggedIn] = useState(!!localStorage.getItem('token'));
    const [userName, setUserName] = useState(localStorage.getItem('userName') || '');
    const [mode, setMode] = useState('login');
    const [form, setForm] = useState({ full_name: '', email: '', password: '' });

    const [places, setPlaces] = useState([]);
    const [active, setActive] = useState(null);
    const [points, setPoints] = useState(0);
    const [history, setHistory] = useState([]);
    const [showHistory, setShowHistory] = useState(false);
    const [query, setQuery] = useState('');
    const [onlyAvailable, setOnlyAvailable] = useState(false);
    const [report, setReport] = useState(emptyReport);

    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState(null);
    const [lastCall, setLastCall] = useState(null);

    const showError = (error) => setMessage({ type: 'error', text: error.message });
    const showOk = (text) => setMessage({ type: 'ok', text });

    useEffect(() => {
        const handler = (e) => setLastCall(e.detail);
        window.addEventListener('api-status', handler);
        return () => window.removeEventListener('api-status', handler);
    }, []);

    const logout = useCallback(() => {
        localStorage.removeItem('token');
        localStorage.removeItem('userName');
        setLoggedIn(false);
        setPlaces([]);
        setActive(null);
        setPoints(0);
        setHistory([]);
    }, []);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const placesPath = onlyAvailable ? '/places/available' : '/places';
            const [p, c, pt] = await Promise.all([
                apiRequest(placesPath),
                apiRequest('/checkins'),
                apiRequest('/points')
            ]);
            setPlaces(p.places || []);
            setActive((c.checkins || []).find((x) => !x.checked_out_at) || null);
            setPoints(pt.total_points);
            setHistory(pt.history || []);
        } catch (error) {
            if (error.status === 401) return logout();
            showError(error);
        } finally {
            setLoading(false);
        }
    }, [onlyAvailable, logout]);

    useEffect(() => {
        if (loggedIn) loadData();
    }, [loggedIn, loadData]);

    const setField = (key) => (e) => setForm({ ...form, [key]: e.target.value });
    const setReportField = (key) => (e) => setReport({ ...report, [key]: e.target.value });

    async function submitAuth(e) {
        e.preventDefault();
        setMessage(null);
        try {
            const isRegister = mode === 'register';
            const body = isRegister
                ? form
                : { email: form.email, password: form.password };

            // Register dan login sama-sama mengembalikan token
            const result = await apiRequest(
                isRegister ? '/auth/register' : '/auth/login',
                { method: 'POST', body: JSON.stringify(body) }
            );

            localStorage.setItem('token', result.token);
            localStorage.setItem('userName', result.user.full_name);
            setUserName(result.user.full_name);
            setLoggedIn(true);
        } catch (error) {
            showError(error);
        }
    }

    async function checkin(placeId) {
        setMessage(null);
        try {
            await apiRequest('/checkins', {
                method: 'POST',
                body: JSON.stringify({ place_id: placeId })
            });
            showOk('Check-in berhasil. Kamu sekarang bisa melapor kondisi.');
            loadData();
        } catch (error) {
            showError(error);
        }
    }

    async function sendReport() {
        setMessage(null);
        try {
            const body = {
                place_id: active.place_id,
                crowd_level: report.crowd_level,
                socket_available: report.socket_available,
                wifi_speed: report.wifi_speed
            };
            if (report.wifi_mbps !== '') body.wifi_mbps = Number(report.wifi_mbps);

            const result = await apiRequest('/reports', {
                method: 'POST',
                body: JSON.stringify(body)
            });
            showOk(result.message);
            loadData();
        } catch (error) {
            showError(error);
        }
    }

    async function checkout() {
        setMessage(null);
        try {
            const result = await apiRequest(`/checkins/${active.checkin_id}/checkout`, {
                method: 'POST'
            });
            showOk(result.message);
            loadData();
        } catch (error) {
            showError(error);
        }
    }

    const visiblePlaces = places.filter((p) =>
        p.place_name.toLowerCase().includes(query.toLowerCase())
    );

    if (!loggedIn) {
        return (
            <main className="login-container">
                <form onSubmit={submitAuth} className="login-card">
                    <h1>Cari Spot</h1>
                    <p>Cek kondisi tempat nongkrong dan kerja di sekitar kampus.</p>

                    {mode === 'register' && (
                        <input
                            placeholder="Nama lengkap"
                            value={form.full_name}
                            onChange={setField('full_name')}
                            required
                        />
                    )}
                    <input
                        type="email"
                        placeholder="Email"
                        value={form.email}
                        onChange={setField('email')}
                        required
                    />
                    <input
                        type="password"
                        placeholder="Password (min. 6 karakter)"
                        value={form.password}
                        onChange={setField('password')}
                        required
                    />

                    <button type="submit">{mode === 'login' ? 'Masuk' : 'Daftar'}</button>

                    {message && <p className={`msg ${message.type}`}>{message.text}</p>}

                    <button
                        type="button"
                        className="link"
                        onClick={() => {
                            setMode(mode === 'login' ? 'register' : 'login');
                            setMessage(null);
                        }}
                    >
                        {mode === 'login' ? 'Belum punya akun? Daftar' : 'Sudah punya akun? Masuk'}
                    </button>
                </form>
            </main>
        );
    }

    return (
        <main className="container">
            <header>
                <div>
                    <h1>Cari Spot</h1>
                    <p>
                        Halo, <strong>{userName}</strong> · {points} poin{' '}
                        <button className="link" onClick={() => setShowHistory(!showHistory)}>
                            {showHistory ? 'Sembunyikan riwayat' : 'Lihat riwayat poin'}
                        </button>
                    </p>
                </div>
                <button onClick={logout}>
                    <LogOut size={16} /> Logout
                </button>
            </header>

            {showHistory && (
                <section className="history-panel">
                    <h2>Riwayat poin</h2>
                    <p className="hint">Riwayat ini tidak bisa diubah atau dihapus (dijaga trigger database).</p>
                    {history.length === 0 ? (
                        <p>Belum ada poin.</p>
                    ) : (
                        <table>
                            <thead>
                                <tr><th>Waktu</th><th>Poin</th><th>Keterangan</th></tr>
                            </thead>
                            <tbody>
                                {history.map((h) => (
                                    <tr key={h.point_log_id}>
                                        <td>{formatTime(h.created_at)}</td>
                                        <td>+{h.points_change}</td>
                                        <td>{h.description}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </section>
            )}

            {active && (
                <section className="active-panel">
                    <h2>Kamu sedang di {active.place_name}</h2>
                    <p>Check-in sejak {formatTime(active.checked_in_at)}</p>

                    <div className="report-form">
                        <label>Keramaian
                            <select value={report.crowd_level} onChange={setReportField('crowd_level')}>
                                <option value="SEPI">Sepi</option>
                                <option value="SEDANG">Sedang</option>
                                <option value="RAMAI">Ramai</option>
                            </select>
                        </label>
                        <label>Colokan
                            <select value={report.socket_available} onChange={setReportField('socket_available')}>
                                <option value="Y">Ada</option>
                                <option value="N">Tidak ada</option>
                            </select>
                        </label>
                        <label>WiFi
                            <select value={report.wifi_speed} onChange={setReportField('wifi_speed')}>
                                <option value="LAMBAT">Lambat</option>
                                <option value="SEDANG">Sedang</option>
                                <option value="CEPAT">Cepat</option>
                            </select>
                        </label>
                        <label>Speed test (Mbps, opsional)
                            <input
                                type="number"
                                min="0"
                                step="0.1"
                                value={report.wifi_mbps}
                                onChange={setReportField('wifi_mbps')}
                            />
                        </label>
                    </div>

                    <div className="row">
                        <button onClick={sendReport}>Kirim laporan</button>
                        <button onClick={checkout}>Check-out</button>
                    </div>
                </section>
            )}

            <section className="toolbar">
                <h2>Tempat di sekitar kampus</h2>

                <input
                    placeholder="Cari nama tempat..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                />

                <label className="check">
                    <input
                        type="checkbox"
                        checked={onlyAvailable}
                        onChange={(e) => setOnlyAvailable(e.target.checked)}
                    />
                    Sepi dan ada colokan
                </label>

                <button onClick={loadData}>
                    <RefreshCw size={16} /> Refresh
                </button>
            </section>

            {loading && <p>Memuat data...</p>}
            {message && <p className={`msg ${message.type}`}>{message.text}</p>}
            {!loading && visiblePlaces.length === 0 && (
                <p>
                    {onlyAvailable
                        ? 'Belum ada tempat yang sepi dan punya colokan saat ini.'
                        : 'Tidak ada tempat yang cocok.'}
                </p>
            )}

            <section className="place-grid">
                {visiblePlaces.map((place) => {
                    const verified = !!place.crowd_level;
                    const isHere = active && active.place_id === place.place_id;

                    return (
                        <article className="place-card" key={place.place_id}>
                            <div className="place-icon"><MapPin size={26} /></div>
                            <h3>{place.place_name}</h3>
                            <p>{place.category_name}</p>
                            <p>{place.address}</p>

                            {verified ? (
                                <>
                                    <p>Kondisi: {CROWD[place.crowd_level]}</p>
                                    <p>
                                        <Plug size={15} /> Colokan:{' '}
                                        {place.socket_available === 'Y' ? 'Tersedia' : 'Tidak tersedia'}
                                    </p>
                                    <p>
                                        <Wifi size={15} /> WiFi: {WIFI[place.wifi_speed]}
                                        {place.wifi_mbps != null && ` (${place.wifi_mbps} Mbps)`}
                                    </p>
                                    <small>{place.report_count} pelapor berbeda</small>
                                </>
                            ) : (
                                <p>
                                    Belum cukup laporan segar ({place.report_count || 0} dari
                                    minimal 2 pelapor berbeda dalam 30 menit).
                                </p>
                            )}

                            <button onClick={() => checkin(place.place_id)} disabled={!!active}>
                                {!active ? 'Check-in' : isHere ? 'Kamu sedang di sini' : 'Check-out dulu'}
                            </button>
                        </article>
                    );
                })}
            </section>

            <footer className="footer">
                {lastCall
                    ? `Request terakhir: ${lastCall.method} ${lastCall.path} → ${lastCall.status}`
                    : 'Belum ada request.'}
            </footer>
        </main>
    );
}

export default App;