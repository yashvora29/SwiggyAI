import { lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Layout } from './components/Layout.tsx';
import { StudentProvider } from './hooks/useStudent.tsx';
import { ToastProvider } from './hooks/useToast.tsx';
import Home from './pages/Home.tsx';

const Assistant = lazy(() => import('./pages/Assistant.tsx'));
const Explore = lazy(() => import('./pages/Explore.tsx'));
const Budget = lazy(() => import('./pages/Budget.tsx'));
const Events = lazy(() => import('./pages/Events.tsx'));
const Groups = lazy(() => import('./pages/Groups.tsx'));
const GroupOrder = lazy(() => import('./pages/GroupOrder.tsx'));
const Transparency = lazy(() => import('./pages/Transparency.tsx'));
const Rewards = lazy(() => import('./pages/Rewards.tsx'));
const Profile = lazy(() => import('./pages/Profile.tsx'));
const Cart = lazy(() => import('./pages/Cart.tsx'));
const OrderPlaced = lazy(() => import('./pages/OrderPlaced.tsx'));
const Credits = lazy(() => import('./pages/Credits.tsx'));
const NotFound = lazy(() => import('./pages/NotFound.tsx'));

export const App = () => (
  <MotionConfig reducedMotion="user">
    <ToastProvider>
      <BrowserRouter>
        <StudentProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="assistant" element={<Assistant />} />
              <Route path="explore" element={<Explore />} />
              <Route path="budget" element={<Budget />} />
              <Route path="events" element={<Events />} />
              <Route path="groups" element={<Groups />} />
              <Route path="groups/:id" element={<GroupOrder />} />
              <Route path="transparency" element={<Transparency />} />
              <Route path="rewards" element={<Rewards />} />
              <Route path="profile" element={<Profile />} />
              <Route path="cart" element={<Cart />} />
              <Route path="orders/:id" element={<OrderPlaced />} />
              <Route path="credits" element={<Credits />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </StudentProvider>
      </BrowserRouter>
    </ToastProvider>
  </MotionConfig>
);
