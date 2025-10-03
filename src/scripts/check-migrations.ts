import { AppDataSource } from '../database/data-source';

async function checkMigrationStatus() {
    try {
        console.log('🔄 Conectando ao banco de dados...');
        await AppDataSource.initialize();
        console.log('✅ Conectado ao banco de dados!');

        // Verificar migrations já executadas
        const executedMigrations = await AppDataSource.query(
            'SELECT * FROM migrations ORDER BY id ASC'
        );

        console.log('\n📋 Migrations já executadas:');
        if (executedMigrations.length === 0) {
            console.log('   Nenhuma migration executada ainda');
        } else {
            executedMigrations.forEach((migration: any) => {
                const date = new Date(parseInt(migration.timestamp));
                console.log(`   ✅ ${migration.name} (${date.toLocaleString()})`);
            });
        }

        // Verificar se nossa migration de múltiplos pets já foi executada
        const ourMigration = executedMigrations.find((m: any) => 
            m.name.includes('AddMultiplePetsAndServicesToAppointments')
        );

        if (ourMigration) {
            console.log('\n✅ A migration de múltiplos pets já foi executada!');
        } else {
            console.log('\n⚠️  A migration de múltiplos pets ainda não foi executada.');
            console.log('   Execute: npm run migration:run para aplicá-la');
        }

        console.log('\n🔄 Fechando conexão...');
        await AppDataSource.destroy();
        process.exit(0);

    } catch (error) {
        console.error('❌ Erro ao verificar status das migrations:', error);
        
        if (AppDataSource.isInitialized) {
            await AppDataSource.destroy();
        }
        
        process.exit(1);
    }
}

// Executar o script
checkMigrationStatus(); 