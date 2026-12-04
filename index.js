import express from "express";
import bodyParser from "body-parser";
import bcrypt from "bcrypt";
import pg from "pg";
import session from "express-session";
import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import env from "dotenv";

const app = express();
const port = 3000;
env.config();
const SaltRounds = process.env.salt_rounds;


app.use(express.static("public"));
app.use(bodyParser.urlencoded({extended:true}));

const sessionMiddleware = session({
    secret: process.env.session_secret,
    resave: false,
    saveUninitialized:false,
    cookie: {maxAge: 1000 * 60 * 60 * 24}
});

app.use(sessionMiddleware);
app.use(passport.initialize());
app.use(passport.session());

app.use((req,res,next) => {
    res.locals.user = req.user;
    next();
})

const db = new pg.Client({
    user: process.env.db_user,
    host: process.env.db_host,
    database: process.env.db_name,
    password: process.env.db_pass,
    port: process.env.db_port
})
db.connect();

passport.use(
    new LocalStrategy(
        {usernameField: "user"},
        async (user,password, done) => {
            try{
        const result = await db.query("SELECT * FROM users WHERE name = $1",[user])

        if(result.rows.length > 0){
            const Storedpass = result.rows[0].password;
            const fullUser = result.rows[0];

            bcrypt.compare(password,Storedpass, (err,result) => {
                if(err){
                    console.log(err);
                    return done(null,false,{message:"Server error contact owner(Anerooth 😎)"});
                }
                else if(result){
                    return done(null,fullUser);
                }
                else{
                   return done(null,false,{message:"name or password is wrong"});
                }
            })
        }
        else{
            return done(null,false,{message:"name or password is wrong"});
        }
    }catch(err){
        console.log(err);
        return done(null,false,{message:"we are facing technical issues contact owner(Anerooth 😎)"});
            }
        }
    )
)

function requireAuth(req,res, next){
    if(req.isAuthenticated()) return next();
    res.redirect("/login");
}

app.get("/mainfeed",requireAuth, async (req,res) => {

    // console.log("here");
    try{
        const result = await db.query("SELECT * FROM public_posts ORDER BY time DESC,id DESC");
        res.render("mainfeed.ejs",{posts:result});
    }
    catch(err){
        res.render("error.ejs");
    }
   
})

app.post("/logout",(req,res,next)=>{
    req.logout(err => err ? next(err):res.redirect("/login"))
})


app.get("/allprivatemessages",requireAuth,async (req,res)=>{
    const person = req.user.name;
    try{
    const response = await db.query("SELECT DISTINCT CASE WHEN senders_name = $1 THEN receivers_name ELSE senders_name END AS other_person FROM private_messages WHERE $1 IN (senders_name,receivers_name)",[person]);

    res.render("allprivatemsgs.ejs",{people:response.rows});

    }catch(err){
        res.render("error.ejs");
    }
})

app.post("/newmsg",requireAuth,async (req,res)=>{
    const sender = req.user.name;
    const receiver = req.body.reciever;

    try{
        const response = await db.query("SELECT DISTINCT CASE WHEN senders_name = $1 THEN receivers_name ELSE senders_name END AS other_person FROM private_messages WHERE $1 IN (senders_name,receivers_name)",[sender]);
        const exists = response.rows.some((row) => row.other_person === receiver);

        if(exists){
            res.render("allprivatemsgs.ejs",{userExist:"true",people:response.rows})
            }
        else{
            const userChecker = await db.query("SELECT * FROM users WHERE name = $1 LIMIT 1",[receiver]);
            if(userChecker.rowCount === 0){
                res.render("allprivatemsgs.ejs",{userdontexist:"true",people:response.rows});
            }
            else{
                res.render("privatemsg.ejs",{sender:sender,receiver:receiver});
            }
        }
    }
    catch(err){
        console.log(err);
        res.render("error.ejs");
    }
    
})

app.post("/sendmsg",requireAuth,async (req,res)=>{
    const sender = req.user.name;
    const receiver = req.body.receiver;
    const message = req.body.message;
    try{
        await db.query("INSERT INTO private_messages (senders_name,receivers_name,message) VALUES($1,$2,$3)",[sender,receiver,message]);
        res.redirect(`/privatemsg?receiver=${encodeURIComponent(receiver)}`);
    }
    catch(err){
        console.log(err);
        res.redirect("/allprivatemessages");
    }
   
})


app.get("/privatemsg",requireAuth,async (req,res) => {
    const receiver = req.query.receiver;
    try{
    const msgs = await db.query("SELECT * FROM private_messages WHERE (senders_name = $1 AND receivers_name = $2) OR (senders_name = $2 AND receivers_name = $1) ORDER BY time ASC,id ASC",[req.user.name,receiver]);
    res.render("privatemsg.ejs",{receiver:receiver,messages:msgs.rows});
    }catch(err){
        console.log(err);
        res.render("error.ejs");
    }
})


app.get(["/login","/"], (req,res) => {
    const success = req.session.success;
    delete req.session.success;
    const messages = req.session.messages || [];
    req.session.messages = [];
    res.render("login.ejs",{error:messages[messages.length -1],success});
})

app.post("/login", 
    // console.log("here");
   passport.authenticate("local",{
    successRedirect: "/mainfeed",
    failureRedirect:"/login",
    failureMessage: true
   })
);

app.get("/signup",(req,res) => {
    res.render("signup.ejs")
});

app.post("/publicPost",requireAuth,async (req,res)=>{
    const heading = req.body.title;
    const content = req.body.postBody;
    const person = req.user.name;
    try{
        await db.query("INSERT INTO public_posts (title,content,user_name) VALUES ($1,$2,$3)",[heading,content,person]);
        res.redirect("/mainfeed");
    }
    catch(err){
        console.log(err);
        res.render("error.ejs")
    }
})

app.post("/signup", async (req,res) => {
    let name = req.body.user;
    let pass = req.body.password;
    // console.log(name);
    // console.log(pass);

    try{
        const checkResult = await db.query("SELECT * FROM users WHERE name = $1",[name]);
        // console.log(checkResult);
        if(checkResult.rows.length > 0){
            res.render("signup.ejs",{error:"Seems like you already signed in, consider logging in"});
        }else{
            bcrypt.hash(pass,SaltRounds, async (err,hash) => {
                if(err){
                    console.log(err);
                    res.render("signup.ejs",{error:"Inform owner(Anerooth 😎)"});
                }
                else{
                    try{
                    await db.query("INSERT INTO users (name,password) VALUES ($1,$2)",[name,hash]);
                    console.log(`new user named ${name} added`);
                    req.session.success = "Account created, now log in 🤗";
                    res.redirect("/login");
                    }catch(err){
                        res.render("error.ejs");
                    }
                }
            })
        }
    }catch(err){
        console.log(err);
        res.render("error.ejs");
    }

});

passport.serializeUser((user,done)=>{
    done(null,user.id);
})

passport.deserializeUser( async (id,done)=> {
   try{
    const result = await db.query("SELECT * FROM users WHERE id = $1",[id]);
    done(null,result.rows[0] || false);
   }catch(err){
    done(err);
   }
});

app.use((req,res)=>res.status(404).render("error.ejs",{message:"404 not found 😵"}));

app.listen(port,()=>{
    console.log(`Server Up and an running in port: ${port}`);
})


