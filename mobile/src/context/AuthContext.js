/**
 * Auth Context for managing authentication state across the app.
 */
import React, { createContext, useContext, useState, useEffect } from 'react';
import { authAPI, storage } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [userType, setUserType] = useState(null); // 'admin' or 'professor'
    const [isLoading, setIsLoading] = useState(true);

    // Check authentication status on app load
    useEffect(() => {
        checkAuth();
    }, []);

    const checkAuth = async () => {
        try {
            const loggedIn = await authAPI.isLoggedIn();
            const type = await authAPI.getUserType();
            setIsAuthenticated(loggedIn);
            setUserType(type);
        } catch (error) {
            console.error('Auth check error:', error);
            setIsAuthenticated(false);
            setUserType(null);
        } finally {
            setIsLoading(false);
        }
    };

    const loginAsAdmin = async (password) => {
        try {
            const result = await authAPI.adminLogin(password);
            if (result.status === 'success') {
                setIsAuthenticated(true);
                setUserType('admin');
                return { success: true };
            }
            return { success: false, error: 'Login failed' };
        } catch (error) {
            const message = error.response?.data?.detail || 'Login failed. Please try again.';
            return { success: false, error: message };
        }
    };

    const loginAsProfessor = async (token) => {
        try {
            await authAPI.professorLogin(token);
            setIsAuthenticated(true);
            setUserType('professor');
            return { success: true };
        } catch (error) {
            return { success: false, error: 'Invalid token' };
        }
    };

    const loginAsStudent = async (collegeId) => {
        try {
            const result = await authAPI.studentLogin(collegeId);
            if (result.status === 'success') {
                setIsAuthenticated(true);
                setUserType('student');
                await storage.save('studentData', result);
                return { success: true, data: result };
            }
            return { success: false, error: 'Login failed' };
        } catch (error) {
            const message = error.response?.data?.detail || 'Student not found. Please contact admin.';
            return { success: false, error: message };
        }
    };

    const logout = async () => {
        await authAPI.logout();
        setIsAuthenticated(false);
        setUserType(null);
    };

    const value = {
        isAuthenticated,
        isLoading,
        userType,
        isAdmin: userType === 'admin',
        isProfessor: userType === 'professor',
        isStudent: userType === 'student',
        loginAsAdmin,
        loginAsProfessor,
        loginAsStudent,
        logout,
        checkAuth,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

export default AuthContext;
