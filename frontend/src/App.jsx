import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import ClientPage from './pages/ClientPage';
import ProviderPage from './pages/ProviderPage';

function AppContent() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={styles.loading}>
        <h2>Carregando...</h2>
      </div>
    );
  }

  if (!user) return <LoginPage />;
  if (user.role === 'client') return <ClientPage />;
  if (user.role === 'provider') return <ProviderPage />;
  return <LoginPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <div style={styles.container}>
        <AppContent />
      </div>
    </AuthProvider>
  );
}

const styles = {
  container: {
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    minHeight: '100vh',
    margin: 0,
    padding: 0,
    backgroundColor: '#f5f5f5',
  },
  loading: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: '100vh',
  },
};
