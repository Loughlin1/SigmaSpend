// src/App.jsx
import './App.css';
import { createBrowserRouter, RouterProvider } from 'react-router';
import AppDataProvider from './app/AppDataProvider';
import { routes } from './app/routes';

const router = createBrowserRouter(routes);

function App() {
  return (
    <AppDataProvider>
      <RouterProvider router={router} />
    </AppDataProvider>
  );
}

export default App;
