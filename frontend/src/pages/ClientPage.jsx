import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { getSocket } from '../socket';
import { services, ratings } from '../api';
import MapView from '../components/MapView';
import ChatBox from '../components/ChatBox';

const STATUS_LABELS = {
  pending: 'Aguardando prestador...',
  accepted: 'Prestador a caminho',
  in_progress: 'Serviço em andamento',
  completed: 'Concluído',
  cancelled: 'Cancelado',
};

export default function ClientPage() {
  const { user, logout } = useAuth();
  const [serviceList, setServiceList] = useState([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedService, setSelectedService] = useState(null);
  const [providerLoc, setProviderLoc] = useState(null);
  const [ratingScore, setRatingScore] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [clientLat, setClientLat] = useState(-23.5505);
  const [clientLng, setClientLng] = useState(-46.6333);

  useEffect(() => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setClientLat(pos.coords.latitude);
        setClientLng(pos.coords.longitude);
      },
      () => {}
    );
  }, []);

  const loadServices = async () => {
    try {
      const data = await services.list();
      setServiceList(data);
    } catch {}
  };

  useEffect(() => {
    loadServices();
    const socket = getSocket();
    if (!socket) return;

    socket.on('service_accepted', (data) => {
      loadServices();
      setSelectedService((prev) => (prev?.id === data.id ? { ...prev, ...data } : prev));
    });

    socket.on('service_taken', ({ id }) => {
      setServiceList((prev) =>
        prev.map((s) => (s.id === id ? { ...s, status: 'accepted' } : s))
      );
    });

    socket.on('chat_message', (msg) => {
      setSelectedService((prev) => {
        if (prev && prev.id === msg.service_id) {
          return { ...prev, messages: [...(prev.messages || []), msg] };
        }
        return prev;
      });
    });

    socket.on('provider_location', (data) => {
      if (selectedService && data.service_id === selectedService.id) {
        setProviderLoc(data);
      }
    });

    socket.on('connect', loadServices);

    return () => {
      socket.off('service_accepted');
      socket.off('service_taken');
      socket.off('chat_message');
      socket.off('provider_location');
    };
  }, [selectedService?.id]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await services.create({ title, description, lat: clientLat, lng: clientLng });
      setTitle('');
      setDescription('');
      loadServices();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleCancel = async (serviceId) => {
    try {
      await services.updateStatus(serviceId, 'cancelled');
      loadServices();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleRate = async (e) => {
    e.preventDefault();
    if (!selectedService) return;
    try {
      await ratings.create({
        service_id: selectedService.id,
        rated_id: selectedService.accepted_by,
        score: ratingScore,
        comment: ratingComment,
      });
      alert('Avaliação enviada!');
      setRatingScore(5);
      setRatingComment('');
      loadServices();
    } catch (err) {
      alert(err.message);
    }
  };

  const openService = (svc) => {
    setSelectedService({ ...svc, messages: [] });
    setProviderLoc(null);
  };

  const activeService = serviceList.find(
    (s) => s.status === 'accepted' || s.status === 'in_progress'
  );
  const pendingServices = serviceList.filter((s) => s.status === 'pending');
  const historyServices = serviceList.filter(
    (s) => s.status === 'completed' || s.status === 'cancelled'
  );

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <h1 style={styles.headerTitle}>Olá, {user.name}!</h1>
        <button onClick={logout} style={styles.logoutBtn}>Sair</button>
      </header>

      <div style={styles.content}>
        <div style={styles.left}>
          <div style={styles.card}>
            <h3>Solicitar Serviço</h3>
            <form onSubmit={handleCreate} style={styles.form}>
              <input
                style={styles.input}
                placeholder="Título do serviço"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
              <textarea
                style={styles.textarea}
                placeholder="Descrição (opcional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <button style={styles.primaryBtn} type="submit">
                Solicitar
              </button>
            </form>
          </div>

          {activeService && (
            <div style={styles.card}>
              <h3>Serviço Ativo</h3>
              <div style={styles.serviceItem}>
                <strong>{activeService.title}</strong>
                <span style={styles.badge(activeService.status)}>
                  {STATUS_LABELS[activeService.status]}
                </span>
                {activeService.accepted_name && (
                  <p style={styles.small}>Prestador: {activeService.accepted_name}</p>
                )}
                <div style={styles.actions}>
                  <button onClick={() => openService(activeService)} style={styles.smallBtn}>
                    Abrir
                  </button>
                  {activeService.status === 'accepted' && (
                    <button onClick={() => handleCancel(activeService.id)} style={styles.dangerBtn}>
                      Cancelar
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {pendingServices.length > 0 && (
            <div style={styles.card}>
              <h3>Aguardando Prestadores ({pendingServices.length})</h3>
              {pendingServices.map((svc) => (
                <div key={svc.id} style={styles.serviceItem}>
                  <strong>{svc.title}</strong>
                  <span style={styles.badge(svc.status)}>Aguardando...</span>
                  <button onClick={() => handleCancel(svc.id)} style={styles.dangerBtn}>
                    Cancelar
                  </button>
                </div>
              ))}
            </div>
          )}

          {historyServices.length > 0 && (
            <div style={styles.card}>
              <h3>Histórico</h3>
              {historyServices.map((svc) => (
                <div key={svc.id} style={styles.serviceItem}>
                  <strong>{svc.title}</strong>
                  <span style={styles.badge(svc.status)}>
                    {STATUS_LABELS[svc.status]}
                  </span>
                  {svc.status === 'completed' && (
                    <button onClick={() => openService(svc)} style={styles.smallBtn}>
                      Avaliar
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={styles.right}>
          {selectedService ? (
            <div style={styles.detailCard}>
              <h2>{selectedService.title}</h2>
              <p>{selectedService.description}</p>
              <span style={styles.badge(selectedService.status)}>
                {STATUS_LABELS[selectedService.status]}
              </span>

              <div style={styles.mapContainer}>
                <MapView
                  clientLat={clientLat}
                  clientLng={clientLng}
                  providerLoc={providerLoc}
                />
              </div>

              {(selectedService.status === 'accepted' || selectedService.status === 'in_progress') && (
                <ChatBox serviceId={selectedService.id} userId={user.id} />
              )}

              {selectedService.status === 'completed' && (
                <form onSubmit={handleRate} style={styles.form}>
                  <h3>Avaliar Prestador</h3>
                  <select
                    style={styles.input}
                    value={ratingScore}
                    onChange={(e) => setRatingScore(Number(e.target.value))}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>{n} estrela(s)</option>
                    ))}
                  </select>
                  <textarea
                    style={styles.textarea}
                    placeholder="Comentário (opcional)"
                    value={ratingComment}
                    onChange={(e) => setRatingComment(e.target.value)}
                  />
                  <button style={styles.primaryBtn} type="submit">Enviar Avaliação</button>
                </form>
              )}

              <button onClick={() => setSelectedService(null)} style={styles.smallBtn}>
                Fechar
              </button>
            </div>
          ) : (
            <div style={styles.placeholder}>
              <p>Selecione um serviço para ver detalhes</p>
              <div style={styles.mapContainer}>
                <MapView clientLat={clientLat} clientLng={clientLng} providerLoc={null} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const styles = {
  container: { minHeight: '100vh', backgroundColor: '#f5f5f5' },
  header: {
    background: '#667eea',
    color: 'white',
    padding: '1rem 2rem',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: { margin: 0, fontSize: '1.3rem' },
  logoutBtn: {
    background: 'rgba(255,255,255,0.2)',
    border: 'none',
    color: 'white',
    padding: '8px 16px',
    borderRadius: '8px',
    cursor: 'pointer',
  },
  content: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '16px',
    padding: '16px',
    maxWidth: '1200px',
    margin: '0 auto',
  },
  left: { display: 'flex', flexDirection: 'column', gap: '12px' },
  right: {},
  card: {
    background: 'white',
    borderRadius: '12px',
    padding: '16px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
  },
  detailCard: {
    background: 'white',
    borderRadius: '12px',
    padding: '20px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
    position: 'sticky',
    top: '16px',
  },
  placeholder: {
    background: 'white',
    borderRadius: '12px',
    padding: '20px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
    color: '#999',
    textAlign: 'center',
    position: 'sticky',
    top: '16px',
  },
  form: { display: 'flex', flexDirection: 'column', gap: '8px' },
  input: {
    padding: '10px',
    borderRadius: '8px',
    border: '1px solid #ddd',
    fontSize: '0.95rem',
    width: '100%',
    boxSizing: 'border-box',
  },
  textarea: {
    padding: '10px',
    borderRadius: '8px',
    border: '1px solid #ddd',
    fontSize: '0.95rem',
    width: '100%',
    boxSizing: 'border-box',
    minHeight: '60px',
    resize: 'vertical',
  },
  primaryBtn: {
    padding: '10px',
    borderRadius: '8px',
    border: 'none',
    background: '#667eea',
    color: 'white',
    fontWeight: 600,
    cursor: 'pointer',
  },
  smallBtn: {
    padding: '6px 12px',
    borderRadius: '6px',
    border: '1px solid #ddd',
    background: 'white',
    cursor: 'pointer',
    fontSize: '0.85rem',
  },
  dangerBtn: {
    padding: '6px 12px',
    borderRadius: '6px',
    border: 'none',
    background: '#ff4444',
    color: 'white',
    cursor: 'pointer',
    fontSize: '0.85rem',
  },
  badge: (status) => ({
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: '12px',
    fontSize: '0.8rem',
    fontWeight: 600,
    background:
      status === 'pending' ? '#fff3cd' :
      status === 'accepted' ? '#cce5ff' :
      status === 'in_progress' ? '#d4edda' :
      status === 'completed' ? '#d1ecf1' : '#f8d7da',
    color:
      status === 'pending' ? '#856404' :
      status === 'accepted' ? '#004085' :
      status === 'in_progress' ? '#155724' :
      status === 'completed' ? '#0c5460' : '#721c24',
  }),
  serviceItem: {
    padding: '10px 0',
    borderBottom: '1px solid #eee',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  actions: {
    display: 'flex',
    gap: '8px',
    marginTop: '4px',
  },
  small: { margin: 0, fontSize: '0.85rem', color: '#666' },
  mapContainer: {
    height: '250px',
    borderRadius: '8px',
    overflow: 'hidden',
    margin: '12px 0',
  },
};
