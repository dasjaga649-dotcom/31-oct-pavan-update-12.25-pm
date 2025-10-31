interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  isMobile: boolean;
}

// Sidebar intentionally removed Quick Actions and Recent Queries per request.
export default function Sidebar(_props: SidebarProps) {
  return null;
}
