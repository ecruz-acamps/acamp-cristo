FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production PORT=4005
EXPOSE 4005
USER node
CMD ["npm", "start"]
