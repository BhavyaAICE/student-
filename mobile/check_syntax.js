const parser = require('@babel/parser');
const fs = require('fs');

const files = [
    'src/screens/admin/AdminDashboardScreen.js',
    'src/screens/admin/ManageBranchesScreen.js',
    'src/screens/admin/BranchDetailScreen.js',
    'src/navigation/AppNavigator.js',
];

files.forEach(file => {
    try {
        const code = fs.readFileSync(file, 'utf8');
        parser.parse(code, { sourceType: 'module', plugins: ['jsx'] });
        console.log(`OK: ${file}`);
    } catch (e) {
        console.log(`ERROR in ${file}: ${e.message}`);
    }
});
