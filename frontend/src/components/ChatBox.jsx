import { useState, useEffect, useRef } from 'react';
import { getSocket } from '../socket';

export default function ChatBox({ serviceId, userId }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const handler = (msg) => {
      if (msg.service_id === serviceId) {
        setMessages((prev) => [...prev, msg]);
      }
    };

    socket.on('chat_message', handler);
    return () => socket.off('chat_message', handler);
  }, [serviceId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = (e) => {
    e.preventDefault();
    if (!input.trim()) return;

    const socket = getSocket();
    if (!socket) return;

    socket.emit('chat_send', { service_id: serviceId, content: input });
    setInput('');
  };

  return (
    <div style={styles.container}>
      <h4 style={styles.title}>Chat</h4>
      <div style={styles.messages}>
        {messages.length === 0 && (
          <p style={styles.empty}>Nenhuma mensagem ainda</p>
        )}
        {messages.map((msg, i) => (
          <div
            key={msg.id || i}
            style={{
              ...styles.msg,
              alignSelf: msg.sender_id === userId ? 'flex-end' : 'flex-start',
              background: msg.sender_id === userId ? '#667eea' : '#eee',
              color: msg.sender_id === userId ? 'white' : '#333',
            }}
          >
            <strong style={{ fontSize: '0.75rem' }}>
              {msg.sender_name || (msg.sender_id === userId ? 'Você' : 'Outro')}
            </strong>
            <p style={{ margin: '2px 0 0' }}>{msg.content}</p>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSend} style={styles.form}>
        <input
          style={styles.input}
          placeholder="Digite sua mensagem..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button style={styles.btn} type="submit">
          Enviar
        </button>
      </form>
    </div>
  );
}

const styles = {
  container: {
    border: '1px solid #ddd',
    borderRadius: '8px',
    overflow: 'hidden',
    marginTop: '12px',
  },
  title: {
    margin: 0,
    padding: '10px',
    background: '#f8f9fa',
    borderBottom: '1px solid #ddd',
    fontSize: '0.95rem',
  },
  messages: {
    padding: '10px',
    maxHeight: '200px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  msg: {
    padding: '6px 10px',
    borderRadius: '12px',
    maxWidth: '80%',
    fontSize: '0.9rem',
  },
  empty: {
    textAlign: 'center',
    color: '#999',
    fontSize: '0.85rem',
  },
  form: {
    display: 'flex',
    borderTop: '1px solid #ddd',
  },
  input: {
    flex: 1,
    padding: '10px',
    border: 'none',
    outline: 'none',
    fontSize: '0.9rem',
  },
  btn: {
    padding: '10px 16px',
    background: '#667eea',
    color: 'white',
    border: 'none',
    cursor: 'pointer',
    fontWeight: 600,
  },
};
