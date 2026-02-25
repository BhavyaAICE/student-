import React, { useState, useEffect, useCallback } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text, View } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons'; // Added Vector Icons
import { colors } from '../styles/theme';
import { Storage, getStudentSession, getStudentNotifications, getTeacherSession, getTeacherNotifications, getAllStudentAssignments } from '../services/api';

// Common Screens
import PortalSelectScreen from '../screens/common/PortalSelectScreen';
import AdminPortalScreen from '../screens/common/AdminPortalScreen';

// Student Screens
import StudentLoginScreen from '../screens/student/StudentLoginScreen';
import StudentDashboardScreen from '../screens/student/StudentDashboardScreen';
import MarksScreen from '../screens/student/MarksScreen';
import SubjectDetailScreen from '../screens/student/SubjectDetailScreen';
import LeaveApplyScreen from '../screens/student/LeaveApplyScreen';
import NotificationsScreen from '../screens/student/NotificationsScreen';
import StudentTimetableScreen from '../screens/student/StudentTimetableScreen';
import FacultyRatingScreen from '../screens/student/FacultyRatingScreen';
import StudentAssignmentsScreen from '../screens/student/StudentAssignmentsScreen';

// Teacher Screens
import TeacherLoginScreen from '../screens/teacher/TeacherLoginScreen';
import TeacherDashboardScreen from '../screens/teacher/TeacherDashboardScreen';
import BatchAdminScreen from '../screens/teacher/BatchAdminScreen';
import MarkAttendanceScreen from '../screens/teacher/MarkAttendanceScreen';
import StudyMaterialScreen from '../screens/teacher/StudyMaterialScreen';
import ManualAttendanceScreen from '../screens/teacher/ManualAttendanceScreen';
import EnterMarksScreen from '../screens/teacher/MarksClassSelectionScreen';
import MarksEntryDetailScreen from '../screens/teacher/MarksEntryDetailScreen';
import TeacherTimetableScreen from '../screens/teacher/TeacherTimetableScreen';
import TeacherNotificationsScreen from '../screens/teacher/TeacherNotificationsScreen';
import AssignmentsScreen from '../screens/teacher/AssignmentsScreen';

// Admin Screens
import AdminLoginScreen from '../screens/admin/AdminLoginScreen';
import AdminDashboardScreen from '../screens/admin/AdminDashboardScreen';
import ManageTeachersScreen from '../screens/admin/ManageTeachersScreen';
import ManageBranchesScreen from '../screens/admin/ManageBranchesScreen';
import BranchDetailScreen from '../screens/admin/BranchDetailScreen';
import ManageSectionsScreen from '../screens/admin/ManageSectionsScreen';
import StudentAnalyticsScreen from '../screens/admin/StudentAnalyticsScreen';
import StudentDirectoryScreen from '../screens/admin/StudentDirectoryScreen';
import RegisterStudentScreen from '../screens/admin/RegisterStudentScreen';
import SendNotificationsScreen from '../screens/admin/SendNotificationsScreen';
import DebarredListScreen from '../screens/admin/DebarredListScreen';
import BranchAllocationScreen from '../screens/admin/BranchAllocationScreen';
import ManageSubjectsScreen from '../screens/admin/ManageSubjectsScreen';
import TimetableScreen from '../screens/admin/TimetableScreen';
import FacultyRatingsScreen from '../screens/admin/FacultyRatingsScreen';
import LeaveLogScreen from '../screens/admin/LeaveLogScreen';
import AttendanceOverviewScreen from '../screens/admin/AttendanceOverviewScreen';

// Super Admin Screens
import SuperAdminLoginScreen from '../screens/superadmin/SuperAdminLoginScreen';
import SADashboardScreen from '../screens/superadmin/SADashboardScreen';
import SAAnalyticsScreen from '../screens/superadmin/SAAnalyticsScreen';
import SADataLogsScreen from '../screens/superadmin/SADataLogsScreen';
import SAActivityScreen from '../screens/superadmin/SAActivityScreen';

// ─── Shared Dark Theme Palette ───
const navColors = {
    navyDeep: '#060e1a',
    navyPrimary: '#0b1628',
    navyBorder: '#162844',
    steelBlue: '#3d6a9e',
    steelLight: '#5a8ec4',
    whiteSubtle: '#8a9bb5',
    red: '#c0504d',
};

// Placeholder screen for unimplemented features
const PlaceholderScreen = ({ route }) => (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: navColors.navyDeep }}>
        <Text style={{ color: navColors.whiteSubtle, fontSize: 18 }}>
            {route.name} - Coming Soon
        </Text>
    </View>
);

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// Vector Tab Icon Component
const TabIcon = ({ name, focused }) => (
    <FontAwesome5
        name={name}
        size={focused ? 20 : 18}
        color={focused ? navColors.steelLight : navColors.whiteSubtle}
        style={{ marginTop: 4 }}
    />
);

// Vector Tab Icon with Unread Badge
const UnreadBadgeIcon = ({ focused, name, storageKey, fetchItems }) => {
    const [hasUnread, setHasUnread] = useState(false);

    useEffect(() => {
        let mounted = true;
        const checkUnread = async () => {
            try {
                const items = await fetchItems();
                if (!items || items.length === 0) {
                    if (mounted) setHasUnread(false);
                    return;
                }
                const lastSeen = await Storage.getItemAsync(storageKey);
                const latestTimestamp = items[0]?.created_at || '';
                if (mounted) setHasUnread(!lastSeen || latestTimestamp > lastSeen);
            } catch (e) {
                // Silently fail
            }
        };
        checkUnread();
        const interval = setInterval(checkUnread, 30000);
        return () => { mounted = false; clearInterval(interval); };
    }, [focused]);

    return (
        <View style={{ marginTop: 4 }}>
            <FontAwesome5
                name={name}
                size={focused ? 20 : 18}
                color={focused ? navColors.steelLight : navColors.whiteSubtle}
            />
            {hasUnread && (
                <View style={{
                    position: 'absolute', top: -4, right: -6,
                    width: 10, height: 10, borderRadius: 5,
                    backgroundColor: navColors.red,
                    borderWidth: 1.5, borderColor: navColors.navyPrimary,
                }} />
            )}
        </View>
    );
};

// Shared Tab Bar Options
const sharedScreenOptions = {
    headerShown: false,
    tabBarStyle: {
        backgroundColor: navColors.navyPrimary,
        borderTopColor: navColors.navyBorder,
        borderTopWidth: 1,
        paddingTop: 8,
        paddingBottom: 8,
        height: 65,
    },
    tabBarActiveTintColor: navColors.steelLight,
    tabBarInactiveTintColor: navColors.whiteSubtle,
    tabBarLabelStyle: {
        fontSize: 10,
        fontWeight: '600',
        marginTop: 4,
    },
};

// Student Tab Navigator
const StudentTabs = () => {
    const fetchStudentNotifs = useCallback(async () => {
        try {
            const session = await getStudentSession();
            if (!session?.collegeId) return [];
            const res = await getStudentNotifications(session.collegeId);
            return res.notifications || [];
        } catch { return []; }
    }, []);

    const fetchStudentAssignments = useCallback(async () => {
        try {
            const session = await getStudentSession();
            if (!session?.collegeId) return [];
            const res = await getAllStudentAssignments(session.collegeId);
            return res.assignments || [];
        } catch { return []; }
    }, []);

    return (
        <Tab.Navigator screenOptions={sharedScreenOptions}>
            <Tab.Screen
                name="Dashboard"
                component={StudentDashboardScreen}
                options={{
                    tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} />,
                }}
            />
            <Tab.Screen
                name="Assignments"
                component={StudentAssignmentsScreen}
                options={{
                    tabBarIcon: ({ focused }) => (
                        <UnreadBadgeIcon
                            focused={focused}
                            name="clipboard-list"
                            storageKey="student_assign_last_seen"
                            fetchItems={fetchStudentAssignments}
                        />
                    ),
                }}
            />
            <Tab.Screen
                name="Marks"
                component={MarksScreen}
                options={{
                    tabBarIcon: ({ focused }) => <TabIcon name="chart-bar" focused={focused} />,
                }}
            />
            <Tab.Screen
                name="LeaveApply"
                component={LeaveApplyScreen}
                options={{
                    tabBarLabel: 'Leave',
                    tabBarIcon: ({ focused }) => <TabIcon name="file-signature" focused={focused} />,
                }}
            />
            <Tab.Screen
                name="Notifications"
                component={NotificationsScreen}
                options={{
                    tabBarLabel: 'Notices',
                    tabBarIcon: ({ focused }) => (
                        <UnreadBadgeIcon
                            focused={focused}
                            name="bell"
                            storageKey="student_notif_last_seen"
                            fetchItems={fetchStudentNotifs}
                        />
                    ),
                }}
            />
        </Tab.Navigator>
    );
};

// Teacher Tab Navigator
const TeacherTabs = () => {
    const fetchTeacherNotifs = useCallback(async () => {
        try {
            const session = await getTeacherSession();
            if (!session?.data?.teacherId) return [];
            const res = await getTeacherNotifications(session.data.teacherId, session.token);
            return res.notifications || [];
        } catch { return []; }
    }, []);

    return (
        <Tab.Navigator screenOptions={sharedScreenOptions}>
            <Tab.Screen
                name="TeacherDashboard"
                component={TeacherDashboardScreen}
                options={{
                    tabBarLabel: 'Home',
                    tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} />,
                }}
            />
            <Tab.Screen
                name="MarkAttendance"
                component={MarkAttendanceScreen}
                options={{
                    tabBarLabel: 'Attendance',
                    tabBarIcon: ({ focused }) => <TabIcon name="user-check" focused={focused} />,
                }}
            />
            <Tab.Screen
                name="TeacherTimetable"
                component={TeacherTimetableScreen}
                options={{
                    tabBarLabel: 'Schedule',
                    tabBarIcon: ({ focused }) => <TabIcon name="calendar-alt" focused={focused} />,
                }}
            />
            <Tab.Screen
                name="Assignments"
                component={AssignmentsScreen}
                options={{
                    tabBarIcon: ({ focused }) => <TabIcon name="book" focused={focused} />,
                }}
            />
            <Tab.Screen
                name="EnterMarks"
                component={EnterMarksScreen}
                options={{
                    tabBarLabel: 'Marks',
                    tabBarIcon: ({ focused }) => <TabIcon name="chart-bar" focused={focused} />,
                }}
            />
            <Tab.Screen
                name="TeacherNotifications"
                component={TeacherNotificationsScreen}
                options={{
                    tabBarLabel: 'Notices',
                    tabBarIcon: ({ focused }) => (
                        <UnreadBadgeIcon
                            focused={focused}
                            name="bell"
                            storageKey="teacher_notif_last_seen"
                            fetchItems={fetchTeacherNotifs}
                        />
                    ),
                }}
            />
        </Tab.Navigator>
    );
};

// Admin Tab Navigator
const AdminTabs = () => (
    <Tab.Navigator screenOptions={sharedScreenOptions}>
        <Tab.Screen
            name="AdminDashboard"
            component={AdminDashboardScreen}
            options={{
                tabBarLabel: 'Home',
                tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} />,
            }}
        />
        <Tab.Screen
            name="ManageTeachers"
            component={ManageTeachersScreen}
            options={{
                tabBarLabel: 'Teachers',
                tabBarIcon: ({ focused }) => <TabIcon name="chalkboard-teacher" focused={focused} />,
            }}
        />
        <Tab.Screen
            name="SendNotifications"
            component={SendNotificationsScreen}
            options={{
                tabBarLabel: 'Notify',
                tabBarIcon: ({ focused }) => <TabIcon name="bullhorn" focused={focused} />,
            }}
        />
        <Tab.Screen
            name="DebarredList"
            component={DebarredListScreen}
            options={{
                tabBarLabel: 'Debarred',
                tabBarIcon: ({ focused }) => <TabIcon name="exclamation-triangle" focused={focused} />,
            }}
        />
    </Tab.Navigator>
);

// Super Admin Tab Navigator
const SuperAdminTabs = () => (
    <Tab.Navigator screenOptions={sharedScreenOptions}>
        <Tab.Screen
            name="SADashboard"
            component={SADashboardScreen}
            options={{
                tabBarLabel: 'Home',
                tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} />,
            }}
        />
        <Tab.Screen
            name="SAAnalytics"
            component={SAAnalyticsScreen}
            options={{
                tabBarLabel: 'Analytics',
                tabBarIcon: ({ focused }) => <TabIcon name="chart-pie" focused={focused} />,
            }}
        />
        <Tab.Screen
            name="SADataLogs"
            component={SADataLogsScreen}
            options={{
                tabBarLabel: 'Data',
                tabBarIcon: ({ focused }) => <TabIcon name="clipboard-list" focused={focused} />,
            }}
        />
        <Tab.Screen
            name="SAActivity"
            component={SAActivityScreen}
            options={{
                tabBarLabel: 'Activity',
                tabBarIcon: ({ focused }) => <TabIcon name="bolt" focused={focused} />,
            }}
        />
    </Tab.Navigator>
);

// Main App Navigator
const AppNavigator = () => {
    return (
        <NavigationContainer>
            <Stack.Navigator
                screenOptions={{
                    headerShown: false,
                    contentStyle: { backgroundColor: navColors.navyDeep },
                    animation: 'slide_from_right',
                }}
            >
                {/* Portal Selection */}
                <Stack.Screen name="PortalSelect" component={PortalSelectScreen} />
                <Stack.Screen name="AdminPortalSelect" component={AdminPortalScreen} />

                {/* Student Routes */}
                <Stack.Screen name="StudentLogin" component={StudentLoginScreen} />
                <Stack.Screen name="StudentTabs" component={StudentTabs} />
                <Stack.Screen name="SubjectDetail" component={SubjectDetailScreen} />
                <Stack.Screen name="StudentTimetable" component={StudentTimetableScreen} />
                <Stack.Screen name="FacultyRating" component={FacultyRatingScreen} />
                <Stack.Screen name="StudentAssignments" component={StudentAssignmentsScreen} />

                {/* Teacher Routes */}
                <Stack.Screen name="TeacherLogin" component={TeacherLoginScreen} />
                <Stack.Screen name="TeacherTabs" component={TeacherTabs} />
                <Stack.Screen name="BatchAdmin" component={BatchAdminScreen} />
                <Stack.Screen name="RegisterStudent" component={RegisterStudentScreen} />
                <Stack.Screen name="ManualAttendance" component={ManualAttendanceScreen} />

                <Stack.Screen name="Assignments" component={AssignmentsScreen} />
                <Stack.Screen name="EnterMarksDetail" component={MarksEntryDetailScreen} />

                <Stack.Screen name="Materials" component={PlaceholderScreen} />
                <Stack.Screen name="TeacherTimetable" component={TeacherTimetableScreen} />

                {/* Admin Routes */}
                <Stack.Screen name="AdminLogin" component={AdminLoginScreen} />
                <Stack.Screen name="AdminTabs" component={AdminTabs} />
                <Stack.Screen name="ManageBranches" component={ManageBranchesScreen} />
                <Stack.Screen name="BranchDetail" component={BranchDetailScreen} />
                <Stack.Screen name="ManageSections" component={ManageSectionsScreen} />
                <Stack.Screen name="StudentAnalytics" component={StudentAnalyticsScreen} />
                <Stack.Screen name="ManageSubjects" component={ManageSubjectsScreen} />
                <Stack.Screen name="ManageStudents" component={StudentDirectoryScreen} />
                <Stack.Screen name="StudentDirectory" component={StudentDirectoryScreen} />
                <Stack.Screen name="BranchAllocation" component={BranchAllocationScreen} />
                <Stack.Screen name="ManageTimetable" component={TimetableScreen} />
                <Stack.Screen name="FacultyRatings" component={FacultyRatingsScreen} />
                <Stack.Screen name="LeaveLog" component={LeaveLogScreen} />
                <Stack.Screen name="AttendanceOverview" component={AttendanceOverviewScreen} />

                {/* Super Admin Routes */}
                <Stack.Screen name="SuperAdminLogin" component={SuperAdminLoginScreen} />
                <Stack.Screen name="SuperAdminTabs" component={SuperAdminTabs} />

            </Stack.Navigator>
        </NavigationContainer>
    );
};

export default AppNavigator;