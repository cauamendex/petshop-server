import { AppDataSource } from '../database/data-source';

async function runMigrations() {
    try {
        console.log('🔄 Conectando ao banco de dados...');
        await AppDataSource.initialize();
        console.log('✅ Conectado ao banco de dados!');

        console.log('🔄 Executando migrations...');
        const migrations = await AppDataSource.runMigrations({
            transaction: 'each' // Executa cada migration em uma transação separada
        });

        if (migrations.length === 0) {
            console.log('✅ Nenhuma migration pendente encontrada. Banco já está atualizado!');
        } else {
            console.log(`✅ ${migrations.length} migration(s) executada(s) com sucesso:`);
            migrations.forEach(migration => {
                console.log(`   - ${migration.name}`);
            });
        }

        console.log('🔄 Fechando conexão...');
        await AppDataSource.destroy();
        console.log('✅ Migration concluída com sucesso!');
        process.exit(0);

    } catch (error) {
        console.error('❌ Erro ao executar migrations:', error);
        
        if (AppDataSource.isInitialized) {
            await AppDataSource.destroy();
        }
        
        process.exit(1);
    }
}

// Executar o script
runMigrations(); 