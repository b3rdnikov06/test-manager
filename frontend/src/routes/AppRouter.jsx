import {
    BrowserRouter,
    Routes,
    Route
} from 'react-router-dom';

import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
import TestsPage from '../pages/TestsPage';
import AttemptPage from '../pages/AttemptPage';
import ResultPage from '../pages/ResultPage';
import TeacherTestsPage from '../pages/TeacherTestsPage';
import NotFoundPage from '../pages/NotFoundPage';
import ProtectedRoute from './ProtectedRoute';
import MainLayout from '../layouts/MainLayout';
import CreateTestPage from '../pages/CreateTestPage';
import EditTestPage from '../pages/EditTestPage';
import TestResultsPage from '../pages/TestResultsPage';
import ViewTestPage from '../pages/ViewTestPage';
import StudentsPage from '../pages/StudentsPage';
import StudentResultsPage from '../pages/StudentResultsPage';
import ProfilePage from '../pages/ProfilePage';
import ForgotPasswordPage from '../pages/ForgotPasswordPage';
import HomePage from '../pages/HomePage';

function AppRouter() {
    return (
        <BrowserRouter>
            <Routes>

                <Route
                    path="/"
                    element={
                        <MainLayout>
                            <HomePage />
                        </MainLayout>
                    }
                />

                 <Route
                    path="/forgot-password"
                    element={
                        <ForgotPasswordPage />
                    }
                />

                <Route
                    path="/register"
                    element={
                        <RegisterPage />
                    }
                />

                <Route
                    path="/login"
                    element={<LoginPage />}
                />

                <Route
                    path="/register"
                    element={<RegisterPage />}
                />

                <Route
                path="/tests"
                    element={
                        <ProtectedRoute>
                            <MainLayout>
                                <TestsPage />
                            </MainLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/attempt/:id"
                    element={
                        <ProtectedRoute role="student">
                            <MainLayout>
                                <AttemptPage />
                            </MainLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/results/:id"
                    element={
                        <ProtectedRoute>
                            <MainLayout>
                                <ResultPage />
                            </MainLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/tests/teacher"
                    element={
                        <ProtectedRoute role="teacher">
                            <MainLayout>
                                <TeacherTestsPage />
                            </MainLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="*"
                    element={<NotFoundPage />}
                />

                <Route
                    path="/tests/create"
                    element={
                        <ProtectedRoute role="teacher">
                            <MainLayout>
                                <CreateTestPage />
                            </MainLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/results/tests/:id"
                    element={
                        <ProtectedRoute
                            roles={['teacher']}
                        >
                            <MainLayout>
                                <TestResultsPage />
                            </MainLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/tests/:id/edit"
                    element={
                        <ProtectedRoute role="teacher">
                            <MainLayout>
                                <EditTestPage />
                            </MainLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/tests/:id/view"
                    element={
                        <ProtectedRoute
                            roles={['teacher']}
                        >
                            <MainLayout>
                                <ViewTestPage />
                            </MainLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/students"
                    element={
                        <ProtectedRoute
                            role="teacher"
                        >
                            <MainLayout>
                                <StudentsPage />
                            </MainLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/students/:id"
                    element={
                        <ProtectedRoute>
                            <MainLayout>
                                <StudentResultsPage />
                            </MainLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/profile"
                    element={
                        <ProtectedRoute>
                            <MainLayout>
                                <ProfilePage />
                            </MainLayout>
                        </ProtectedRoute>
                    }
                />

            </Routes>
        </BrowserRouter>
    );
}

export default AppRouter;
