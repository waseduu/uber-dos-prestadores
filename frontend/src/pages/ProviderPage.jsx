import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { getSocket } from '../socket';
import { services, ratings } from '../api';
import MapView from '../components/MapView';
import ChatBox from '../components/ChatBox';

const STATUS_LABELS = {
  pending: 'Aguardando',
  accepted: 'Aceito',
  in_progress: 'Em andamento',
  completed: 'Concluído',
  cancelled: 'Cancelado',
};

export default function ProviderPage() {
  const { user, logout } = useAuth();
  const [serviceList, setServiceList] = useState([]);
  const [selectedService, setSelectedService] = useState(null);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [providerLat, setProviderLat] = useState(-23.5505);
  const [providerLng, setProviderLng] = useState(-46.6333);
  const [locationWatchId, setLocationWatchId] = useState(null);

  useEffect(() => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setProviderLat(pos.coords.latitude);
        setProviderLng(pos.coords.longitude);
      },
      () => {}
    );

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setProviderLat(pos.coords.latitude);
        setProviderLng(pos.coords.longitude);
      },
      () => {},
      { enableHighAccuracy: true }
    );

    setLocationWatchId(watchId);
    return () => {
      if (watchId) navigator.geolocation.clearWatch(watchId);
    };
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

    socket.on('new_service', (data) => {
      setIncomingRequests((prev) => [data, ...prev]);
      setServiceList((prev) => [data, ...prev]);
    });

    socket.on('service_taken', ({ id }) => {
      setIncomingRequests((prev) => prev.filter((r) => r.id !== id));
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

    socket.on('connect', loadServices);

    return () => {
      socket.off('new_service');
      socket.off('service_taken');
      socket.off('chat_message');
    };
  }, []);

  // Send location updates when connected and location changes
  useEffect(() => {
    const socket = getSocket();
    if (!socket?.connected || !selectedService) return;

    const interval = setInterval(() => {
      socket.emit('update_location', {
        lat: providerLat,
        lng: providerLng,
        service_id: selectedService.id,
      });
    }, 5000);

    return () => clearInterval(interval);
  }, [providerLat, providerLng, selectedService?.id]);

  const handleAccept = async (serviceId) => {
    const socket = getSocket();
    if (!socket) return;

    socket.emit('accept_service', serviceId, (err, service) => {
      if (err) {
        alert(err.error || err);
        return;
      }
      setIncomingRequests((prev) => prev.filter((r) => r.id !== serviceId));
      loadServices();
    });
  };

  const handleUpdateStatus = async (serviceId, newStatus) => {
    try {
      await services.updateStatus(serviceId, newStatus);
      loadServices();
    } catch (err) {
      alert(err.message);
    }
  };

  const openService = (svc) => {
    setSelectedService({ ...svc, messages: [] });
  };

  const activeService = serviceList.find(
    (s) => s.accepted_by === user.id && (s.status === 'accepted' || s.status === 'in_progress')
  );

  const myServices = serviceList.filter((s) => s.accepted_by === user.id && s.status !== 'pending');
  const availableServices = serviceList.filter((s) => s.status === 'pending');
  const historyServices = serviceList.filter(
    (s) => s.accepted_by === user.id && (s.status === 'completed' || s.status === 'cancelled')
  );

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <h1 style={styles.headerTitle}>Olá, {user.name}!</h1>
        <div style={styles.headerRight}>
          <span style={styles.rating}>
            {user.avgRating ? `★ ${user.avgRating}` : 'Sem avaliações'}
          </span>
          <button onClick={logout} style={styles.logoutBtn}>Sair</button>
        </div>
      </header>

      <div style={styles.content}>
        <div style={styles.left}>
          {incomingRequests.length > 0 && (
            <div style={styles.card}>
              <h3>Novas Solicitações 🚨</h3>
              {incomingRequests.slice(0, 5).map((req) => (
                <div key={req.id} style={styles.requestItem}>
                  <div>
                    <strong>{req.title}</strong>
                    <p style={styles.small}>{req.description}</p>
                    <p style={styles.small}>
                      {req.client_name ? `Cliente: ${req.client_name}` : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => handleAccept(req.id)}
                    style={styles.acceptBtn}
                  >
                    ACEITAR
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeService && (
            <div style={styles.card}>
              <h3>Serviço Ativo</h3>
              <div style={styles.serviceItem}>
                <strong>{activeService.title}</strong>
                <span style={styles.badge(activeService.status)}>
                  {STATUS_LABELS[activeService.status]}
                </span>
                {activeService.client_name && (
                  <p style={styles.small}>Cliente: {activeService.client_name}</p>
                )}
                <div style={styles.actions}>
                  <button onClick={() => openService(activeService)} style={styles.smallBtn}>
                    Abrir
                  </button>
                  {activeService.status === 'accepted' && (
                    <button
                      onClick={() => handleUpdateStatus(activeService.id, 'in_progress')}
                      style={styles.primaryBtn}
                    >
                      Iniciar Serviço
                    </button>
                  )}
                  {activeService.status === 'in_progress' && (
                    <button
                      onClick={() => handleUpdateStatus(activeService.id, 'completed')}
                      style={styles.completeBtn}
                    >
                      Concluir
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {availableServices.length > 0 && (
            <div style={styles.card}>
              <h3>Disponíveis ({availableServices.length})</h3>
              {availableServices.map((svc) => (
                <div key={svc.id} style={styles.serviceItem}>
                  <strong>{svc.title}</strong>
                  <p style={styles.small}>{svc.description}</p>
                  <button
                    onClick={() => handleAccept(svc.id)}
                    style={styles.acceptBtn}
                  >
                    ACEITAR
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
                      Ver Avaliação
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
                  clientLat={selectedService.lat || -23.5505}
                  clientLng={selectedService.lng || -46.6333}
                  providerLoc={selectedService.accepted_by === user.id ? { lat: providerLat, lng: providerLng } : null}
                />
              </div>

              {(selectedService.status === 'accepted' || selectedService.status === 'in_progress') && (
                <ChatBox serviceId={selectedService.id} userId={user.id} />
              )}

              <button onClick={() => setSelectedService(null)} style={styles.smallBtn}>
                Fechar
              </button>
            </div>
          ) : (
            <div style={styles.placeholder}>
              <p>Selecione um serviço para ver detalhes</p>
              <div style={styles.mapContainer}>
                <MapView clientLat={providerLat} clientLng={providerLng} providerLoc={null} />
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
    background: '#764ba2',
    color: 'white',
    padding: '1rem 2rem',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: { margin: 0, fontSize: '1.3rem' },
  headerRight: { display: 'flex', alignItems: 'center', gap: '16px' },
  rating: { fontSize: '0.95rem' },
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
  input: {
    padding: '10px',
    borderRadius: '8px',
    border: '1px solid #ddd',
    fontSize: '0.95rem',
  },
  primaryBtn: {
    padding: '6px 12px',
    borderRadius: '6px',
    border: 'none',
    background: '#667eea',
    color: 'white',
    cursor: 'pointer',
    fontSize: '0.85rem',
  },
  smallBtn: {
    padding: '6px 12px',
    borderRadius: '6px',
    border: '1px solid #ddd',
    background: 'white',
    cursor: 'pointer',
    fontSize: '0.85rem',
  },
  acceptBtn: {
    padding: '10px 16px',
    borderRadius: '8px',
    border: 'none',
    background: '#28a745',
    color: 'white',
    fontWeight: 700,
    cursor: 'pointer',
    fontSize: '0.9rem',
    whiteSpace: 'nowrap',
  },
  completeBtn: {
    padding: '6px 12px',
    borderRadius: '6px',
    border: 'none',
    background: '#28a745',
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
  requestItem: {
    padding: '12px',
    marginBottom: '8px',
    background: '#f0fff4',
    border: '1px solid #b7eb8f',
    borderRadius: '8px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '12px',
  },
  actions: {
    display: 'flex',
    gap: '8px',
    marginTop: '4px',
    flexWrap: 'wrap',
  },
  small: { margin: 0, fontSize: '0.85rem', color: '#666' },
  mapContainer: {
    height: '250px',
    borderRadius: '8px',
    overflow: 'hidden',
    margin: '12px 0',
  },
};
