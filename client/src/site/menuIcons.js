// Curated, statically imported icon set for stored menus. Keeping the map
// explicit prevents the public bundle from pulling in every lucide icon.
import {
  Home, Info, Users, User, Calendar, Clock, MapPin, Phone, Mail, Heart,
  Star, Bookmark, BookOpen, Church, HandHeart, Gift, Music, Mic, Video, Image,
  Camera, Globe, Link, FileText, Download, Upload, Search, Settings, Bell,
  MessageCircle, Send, Shield, Sun, Moon, Coffee, Car, Baby, GraduationCap,
  Briefcase, DollarSign, CreditCard, ShoppingBag, Sparkles, Leaf, Cross,
} from 'lucide-react';

export const MENU_ICONS = {
  home: Home,
  info: Info,
  users: Users,
  user: User,
  calendar: Calendar,
  clock: Clock,
  'map-pin': MapPin,
  phone: Phone,
  mail: Mail,
  heart: Heart,
  star: Star,
  bookmark: Bookmark,
  'book-open': BookOpen,
  church: Church,
  'hand-heart': HandHeart,
  gift: Gift,
  music: Music,
  mic: Mic,
  video: Video,
  image: Image,
  camera: Camera,
  globe: Globe,
  link: Link,
  'file-text': FileText,
  download: Download,
  upload: Upload,
  search: Search,
  settings: Settings,
  bell: Bell,
  'message-circle': MessageCircle,
  send: Send,
  shield: Shield,
  sun: Sun,
  moon: Moon,
  coffee: Coffee,
  car: Car,
  baby: Baby,
  'graduation-cap': GraduationCap,
  briefcase: Briefcase,
  'dollar-sign': DollarSign,
  'credit-card': CreditCard,
  'shopping-bag': ShoppingBag,
  sparkles: Sparkles,
  leaf: Leaf,
  cross: Cross,
};

export const MENU_ICON_NAMES = Object.keys(MENU_ICONS);

export function menuIcon(name) {
  return MENU_ICONS[name] || null;
}
