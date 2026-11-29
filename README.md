# Treino Possível

Aplicativo mobile desenvolvido em React Native com Expo para geração, personalização e acompanhamento de treinos adaptados ao objetivo, ao tempo disponível e aos equipamentos que o usuário possui no momento.

## Funcionalidades Principais

- **Autenticação e Proteção de Rotas:** Cadastro, login e encerramento de sessão via **Supabase Auth**, com sessão persistente (`AsyncStorage`) e redirecionamento automático entre rotas públicas (`/login`) e áreas privadas (`/(tabs)`).
- **Perfil Personalizado na Nuvem e Offline:** Configuração de nome, objetivo (`Hipertrofia`, `Emagrecimento`, `Manutenção`), dias por semana, minutos disponíveis por sessão e equipamentos disponíveis, sincronizados na tabela `profiles` com cache local.
- **Geração e Substituição de Treinos com IA + Fallback:** Integração com a API do **Google Gemini** (`lib/ia-treino.ts`) para montar sessões adaptadas ao contexto do usuário e sugerir substituições pontuais de exercícios. Caso a chave esteja ausente/inválida, ocorra falha de rede ou tempo limite seja atingido, o aplicativo ativa automaticamente o gerador local (`lib/mock-plano.ts`) sem interromper o uso.
- **Execução e Histórico de Treinos (CRUD):** Registro de séries, cargas, repetições, duração e status (`Concluído` ou `Parcial`), persistidos na tabela `workouts` do PostgreSQL com isolamento por usuário via **Row Level Security (RLS)**, leitura detalhada e exclusão de registros.
- **Recurso Nativo (Notificações Locais):** Agendamento de lembrete diário de treino via `expo-notifications`, com tratamento explícito caso o usuário negue a permissão do sistema.

## Tecnologias Utilizadas

- **React Native** + **Expo SDK 58** (Expo Router)
- **TypeScript**
- **NativeWind v4** (Tailwind CSS para React Native)
- **Supabase** (Authentication, PostgreSQL e Row Level Security)
- **AsyncStorage** (Persistência de sessão e cache local offline)
- **Google Gemini API** (`gemini-2.5-flash`)
- **Expo Notifications** (`expo-notifications`)

## Decisões de Arquitetura (Revisadas)

1. **Migração de Firebase (NoSQL) para Supabase (PostgreSQL Relacional + RLS):**
   - _Alternativas consideradas:_ Firebase Firestore + Firebase Auth vs. Supabase PostgreSQL + Supabase Auth.
   - _Decisão e consequência:_ Optou-se pelo **Supabase** pela modelagem relacional explícita (`profiles` 1:N `workouts` com integridade referencial para `auth.users`) e políticas nativas de **Row Level Security (`auth.uid()`)** no banco, exigindo a criação do script DDL (`supabase/schema_rls.sql`) e adaptação da camada `lib/storage.ts`.
2. **Camada Híbrida de Persistência (`Supabase` + `AsyncStorage`):**
   - _Alternativas consideradas:_ Apenas chamadas remotas diretas vs. sincronização remota com cache local indexado por usuário.
   - _Decisão e consequência:_ Manteve-se a interface de `lib/storage.ts` com gravação remota no Supabase e fallback local no `AsyncStorage`, garantindo resiliência offline sem quebrar as telas construídas na etapa anterior.
3. **IA Generativa com Resiliência e Fallback Local (`lib/ia-treino.ts`):**
   - _Alternativas consideradas:_ Exibir tela de erro bloqueante quando a LLM falhar vs. fallback automático para o motor determinístico (`lib/mock-plano.ts`).
   - _Decisão e consequência:_ Implementou-se requisição com `AbortController` (timeout de 20s) e validação estrita de JSON; qualquer falha de rede, cota ou formato aciona transparentemente o plano local, mantendo o usuário apto a treinar.

## Estrutura do Projeto

```text
├── app/
│   ├── _layout.tsx            # Controle de sessão e proteção de rotas
│   ├── login.tsx              # Tela de login e cadastro
│   ├── (tabs)/
│   │   ├── index.tsx          # Início / resumo e atalho para novo treino
│   │   ├── historico.tsx      # Histórico de treinos realizados
│   │   └── perfil.tsx         # Edição de perfil, lembrete nativo e logout
│   ├── historico/
│   │   └── [id].tsx           # Detalhes e exclusão de um treino realizado
│   └── treino/
│       ├── geracao-ia.tsx     # Configuração rápida do treino do dia
│       ├── plano.tsx          # Revisão do treino gerado por IA/fallback e troca de exercícios
│       └── execucao.tsx       # Execução em tempo real e salvamento no histórico
├── lib/
│   ├── supabase.ts            # Cliente Supabase com adaptador AsyncStorage
│   ├── storage.ts             # Camada de dados (Supabase + fallback/cache AsyncStorage)
│   ├── ia-treino.ts           # Integração Gemini API com timeout e fallback local
│   ├── mock-plano.ts          # Motor local de geração e substituição de exercícios
│   ├── notificacoes.ts        # Recurso nativo de notificações locais e permissões
│   └── types.ts               # Tipagens e constantes do domínio
└── supabase/
    └── schema_rls.sql         # DDL das tabelas, trigger e políticas RLS
```

## Como Executar o Projeto

### 1. Clonar e instalar dependências

```bash
git clone <URL_DO_REPOSITORIO>
cd treino-possivel
npm install
```

### 2. Configurar o banco de dados no Supabase

1. Crie um projeto no [Supabase](https://supabase.com/).
2. Abra o **SQL Editor** e execute o script completo disponível em `supabase/schema_rls.sql`.
3. Em **Authentication -> Providers -> Email**, configure conforme o ambiente de testes (para testes imediatos sem confirmação de e-mail, desative _Confirm email_).

### 3. Configurar variáveis de ambiente

Copie `.env.example` para `.env` na raiz do projeto e preencha suas credenciais:

```bash
cp .env.example .env
```

```env
EXPO_PUBLIC_SUPABASE_URL=[https://seu-projeto.supabase.co](https://seu-projeto.supabase.co)
EXPO_PUBLIC_SUPABASE_ANON_KEY=sua-chave-publica-supabase
EXPO_PUBLIC_GEMINI_API_KEY=sua-chave-gemini-aq
```

### 4. Iniciar o servidor Expo

```bash
npx expo start --clear
```

- Escaneie o QR Code no dispositivo físico com o aplicativo **Expo Go** (ou pressione `a` para Android / `w` para Web).

## Tutorial de Uso do Aplicativo

1. **Cadastro e Login:** Ao abrir o aplicativo, informe e-mail e senha para criar uma conta ou acessar uma conta existente. Sem autenticação, nenhuma tela interna é acessível.
2. **Configuração do Perfil:** Na aba **Perfil**, preencha seu nome, objetivo (`Hipertrofia`, `Emagrecimento` ou `Manutenção`), dias disponíveis na semana, tempo diário e equipamentos disponíveis. Toque em **Salvar perfil** para sincronizar na nuvem.
3. **Lembrete Diário (Notificações):** Ainda na aba **Perfil**, toque em **Ativar** no cartão _Lembrete nativo de treino_ para autorizar e agendar o alerta diário às 18:00 (caso a permissão seja negada, o app exibe um aviso orientativo sem interromper o uso).
4. **Geração de Treino com IA:** Na aba **Início**, toque em **Gerar treino agora**, ajuste o tempo e os equipamentos disponíveis no dia e toque em **Gerar treino**.
5. **Revisão e Substituição de Exercícios:** Na tela **Plano de treino**, confira os exercícios sugeridos pela IA (ou pelo modo fallback local). Caso queira trocar algum exercício, toque em **Substituir exercício**.
6. **Execução e Registro:** Toque em **Iniciar treino**, acompanhe o cronômetro, registre cargas/repetições e marque cada série concluída. Ao finalizar, o treino é salvo automaticamente no banco de dados.
7. **Histórico e Exclusão:** Na aba **Histórico**, visualize todos os treinos concluídos, toque em um registro para abrir os detalhes das séries realizadas ou exclua um treino se desejar.
8. **Encerrar Sessão:** Na aba **Perfil**, toque em **Sair da conta** para encerrar a sessão e retornar à tela de login.
