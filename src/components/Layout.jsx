import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import TaskNotifications from './TaskNotifications';
import './Layout.css';

function Layout() {
  return (
    <div className="app-layout">
      <TaskNotifications />
      <Sidebar />
      <div className="app-main-viewport">
        <Outlet />
      </div>
    </div>
  );
}

export default Layout;

